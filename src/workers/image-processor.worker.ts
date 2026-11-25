export interface ImageWorkerRequestMessage {
  readonly id: string;
  readonly file: Blob;
  readonly primaryMaxDimension: number;
  readonly primaryQuality: number;
  readonly primaryMaxBytes: number;
  readonly thumbnailMaxDimension: number;
  readonly thumbnailQuality: number;
  readonly thumbnailMaxBytes: number;
}

export type ImageWorkerResponseMessage =
  | {
      readonly id: string;
      readonly ok: true;
      readonly primaryBlob: Blob;
      readonly thumbnailBlob: Blob;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly id: string;
      readonly ok: false;
      readonly fallbackRequired: true;
      readonly reason: string;
    };

interface WorkerGlobalLike {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<ImageWorkerRequestMessage>) => void,
  ) => void;
  postMessage: (message: ImageWorkerResponseMessage) => void;
}

const QUALITY_RETRY_STEPS = [0.7, 0.55] as const;

function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  const longestSide = Math.max(srcWidth, srcHeight);
  if (longestSide <= maxDimension) {
    return { width: Math.max(1, Math.round(srcWidth)), height: Math.max(1, Math.round(srcHeight)) };
  }
  const scale = maxDimension / longestSide;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

async function isGenuineWebpBlob(blob: Blob): Promise<boolean> {
  if (blob.type !== 'image/webp' || blob.size < 12) {
    return false;
  }
  const buffer = await blob.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

async function encodeWebpVariant(
  bitmap: ImageBitmap,
  maxDimension: number,
  initialQuality: number,
  maxBytes: number,
): Promise<
  { ok: true; blob: Blob; width: number; height: number } | { ok: false; reason: string }
> {
  const { width, height } = computeTargetDimensions(bitmap.width, bitmap.height, maxDimension);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return { ok: false, reason: 'canvas-context-unavailable' };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);

  const qualityAttempts = [
    initialQuality,
    ...QUALITY_RETRY_STEPS.filter((q) => q < initialQuality),
  ];

  let lastBlob: Blob | null = null;
  for (const quality of qualityAttempts) {
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
    const genuineWebp = await isGenuineWebpBlob(blob);
    if (!genuineWebp) {
      return { ok: false, reason: 'webp-encoding-unsupported' };
    }
    lastBlob = blob;
    if (blob.size <= maxBytes) {
      return { ok: true, blob, width, height };
    }
  }

  return {
    ok: false,
    reason: lastBlob ? 'exceeds-presign-size-limit' : 'encoding-failed',
  };
}

async function decodeBitmap(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(file);
  }
}

const workerScope = globalThis as unknown as WorkerGlobalLike;

workerScope.addEventListener('message', async (event) => {
  const {
    id,
    file,
    primaryMaxDimension,
    primaryQuality,
    primaryMaxBytes,
    thumbnailMaxDimension,
    thumbnailQuality,
    thumbnailMaxBytes,
  } = event.data;

  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    workerScope.postMessage({
      id,
      ok: false,
      fallbackRequired: true,
      reason: 'offscreen-canvas-unavailable',
    });
    return;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await decodeBitmap(file);

    const primary = await encodeWebpVariant(
      bitmap,
      primaryMaxDimension,
      primaryQuality,
      primaryMaxBytes,
    );
    if (!primary.ok) {
      workerScope.postMessage({
        id,
        ok: false,
        fallbackRequired: true,
        reason: primary.reason,
      });
      return;
    }

    const thumbnail = await encodeWebpVariant(
      bitmap,
      thumbnailMaxDimension,
      thumbnailQuality,
      thumbnailMaxBytes,
    );
    if (!thumbnail.ok) {
      workerScope.postMessage({
        id,
        ok: false,
        fallbackRequired: true,
        reason: thumbnail.reason,
      });
      return;
    }

    workerScope.postMessage({
      id,
      ok: true,
      primaryBlob: primary.blob,
      thumbnailBlob: thumbnail.blob,
      width: primary.width,
      height: primary.height,
    });
  } catch {
    workerScope.postMessage({
      id,
      ok: false,
      fallbackRequired: true,
      reason: 'decode-failed',
    });
  } finally {
    bitmap?.close();
  }
});
