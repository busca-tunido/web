import type {
  ImageWorkerRequestMessage,
  ImageWorkerResponseMessage,
} from '@/workers/image-processor.worker';

export const IMAGE_PROCESSOR_CONFIG = {
  PRIMARY_MAX_DIMENSION: 1600,
  PRIMARY_QUALITY: 0.82,
  PRIMARY_MAX_BYTES: 2 * 1024 * 1024,
  THUMBNAIL_MAX_DIMENSION: 400,
  THUMBNAIL_QUALITY: 0.78,
  THUMBNAIL_MAX_BYTES: 300 * 1024,
  DEFAULT_TIMEOUT_MS: 20_000,
  IDLE_TERMINATE_MS: 30_000,
} as const;

export type ProcessedImageReady = {
  readonly status: 'ready';
  readonly primary: Blob;
  readonly thumbnail: Blob;
  readonly width: number;
  readonly height: number;
  readonly primarySizeBytes: number;
  readonly thumbnailSizeBytes: number;
};

export type ProcessedImageFallback = {
  readonly status: 'server-fallback';
  readonly reason: string;
};

export type ProcessImageResult = ProcessedImageReady | ProcessedImageFallback;

export type ProcessImageOptions = {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
};

interface PendingWorkerJob {
  resolve: (result: ProcessImageResult) => void;
  timeoutId: ReturnType<typeof setTimeout>;
  cleanupAbort?: () => void;
}

const QUALITY_RETRY_STEPS = [0.7, 0.55] as const;

let sharedWorker: Worker | null = null;
let idleTerminateTimer: ReturnType<typeof setTimeout> | null = null;
let jobCounter = 0;
const pendingJobs = new Map<string, PendingWorkerJob>();

export function hasWebpMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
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

export async function isWebpBlob(blob: Blob): Promise<boolean> {
  if (blob.type !== 'image/webp' || blob.size < 12) {
    return false;
  }
  try {
    const buffer = await blob.slice(0, 12).arrayBuffer();
    return hasWebpMagicBytes(new Uint8Array(buffer));
  } catch {
    return false;
  }
}

export function computeScaledDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const longestSide = Math.max(safeW, safeH);
  if (longestSide <= maxDimension) {
    return { width: Math.round(safeW), height: Math.round(safeH) };
  }
  const scale = maxDimension / longestSide;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function clearIdleTimer(): void {
  if (idleTerminateTimer !== null) {
    clearTimeout(idleTerminateTimer);
    idleTerminateTimer = null;
  }
}

function scheduleIdleTermination(): void {
  clearIdleTimer();
  if (pendingJobs.size > 0 || !sharedWorker) {
    return;
  }
  idleTerminateTimer = setTimeout(() => {
    if (pendingJobs.size === 0) {
      terminateImageProcessorWorker();
    }
  }, IMAGE_PROCESSOR_CONFIG.IDLE_TERMINATE_MS);
}

function failAllPendingJobs(reason: string): void {
  for (const [id, job] of pendingJobs.entries()) {
    clearTimeout(job.timeoutId);
    job.cleanupAbort?.();
    pendingJobs.delete(id);
    job.resolve({ status: 'server-fallback', reason });
  }
}

export function terminateImageProcessorWorker(): void {
  clearIdleTimer();
  failAllPendingJobs('worker-terminated');
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
}

function getOrCreateWorker(): Worker | null {
  if (
    typeof window === 'undefined' ||
    typeof Worker === 'undefined' ||
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap === 'undefined'
  ) {
    return null;
  }

  if (sharedWorker) {
    clearIdleTimer();
    return sharedWorker;
  }

  try {
    const worker = new Worker(new URL('../workers/image-processor.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<ImageWorkerResponseMessage>) => {
      const payload = event.data;
      const job = pendingJobs.get(payload.id);
      if (!job) return;

      clearTimeout(job.timeoutId);
      job.cleanupAbort?.();
      pendingJobs.delete(payload.id);

      if (payload.ok) {
        job.resolve({
          status: 'ready',
          primary: payload.primaryBlob,
          thumbnail: payload.thumbnailBlob,
          width: payload.width,
          height: payload.height,
          primarySizeBytes: payload.primaryBlob.size,
          thumbnailSizeBytes: payload.thumbnailBlob.size,
        });
      } else {
        job.resolve({
          status: 'server-fallback',
          reason: payload.reason,
        });
      }

      scheduleIdleTermination();
    });

    worker.addEventListener('error', () => {
      sharedWorker?.terminate();
      sharedWorker = null;
      failAllPendingJobs('worker-error');
    });

    sharedWorker = worker;
    return worker;
  } catch {
    return null;
  }
}

function nextJobId(): string {
  jobCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img-job-${Date.now()}-${jobCounter}`;
}

function processWithWorker(
  worker: Worker,
  file: Blob,
  options?: ProcessImageOptions,
): Promise<ProcessImageResult> {
  const timeoutMs = options?.timeoutMs ?? IMAGE_PROCESSOR_CONFIG.DEFAULT_TIMEOUT_MS;
  const signal = options?.signal;

  if (signal?.aborted) {
    return Promise.resolve({ status: 'server-fallback', reason: 'aborted' });
  }

  return new Promise<ProcessImageResult>((resolve) => {
    const id = nextJobId();

    const finish = (result: ProcessImageResult) => {
      const job = pendingJobs.get(id);
      if (!job) return;
      clearTimeout(job.timeoutId);
      job.cleanupAbort?.();
      pendingJobs.delete(id);
      resolve(result);
      scheduleIdleTermination();
    };

    const timeoutId = setTimeout(() => {
      finish({ status: 'server-fallback', reason: 'worker-timeout' });
    }, timeoutMs);

    let cleanupAbort: (() => void) | undefined;
    if (signal) {
      const onAbort = () => {
        finish({ status: 'server-fallback', reason: 'aborted' });
      };
      signal.addEventListener('abort', onAbort, { once: true });
      cleanupAbort = () => signal.removeEventListener('abort', onAbort);
    }

    pendingJobs.set(id, { resolve, timeoutId, cleanupAbort });

    const request: ImageWorkerRequestMessage = {
      id,
      file,
      primaryMaxDimension: IMAGE_PROCESSOR_CONFIG.PRIMARY_MAX_DIMENSION,
      primaryQuality: IMAGE_PROCESSOR_CONFIG.PRIMARY_QUALITY,
      primaryMaxBytes: IMAGE_PROCESSOR_CONFIG.PRIMARY_MAX_BYTES,
      thumbnailMaxDimension: IMAGE_PROCESSOR_CONFIG.THUMBNAIL_MAX_DIMENSION,
      thumbnailQuality: IMAGE_PROCESSOR_CONFIG.THUMBNAIL_QUALITY,
      thumbnailMaxBytes: IMAGE_PROCESSOR_CONFIG.THUMBNAIL_MAX_BYTES,
    };

    try {
      worker.postMessage(request);
    } catch {
      finish({ status: 'server-fallback', reason: 'worker-post-failed' });
    }
  });
}

async function encodeCanvasVariant(
  img: HTMLImageElement,
  maxDimension: number,
  initialQuality: number,
  maxBytes: number,
): Promise<
  { ok: true; blob: Blob; width: number; height: number } | { ok: false; reason: string }
> {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    return { ok: false, reason: 'invalid-image-dimensions' };
  }

  const { width, height } = computeScaledDimensions(naturalW, naturalH, maxDimension);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { ok: false, reason: 'canvas-context-unavailable' };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const qualityAttempts = [
    initialQuality,
    ...QUALITY_RETRY_STEPS.filter((q) => q < initialQuality),
  ];

  for (const quality of qualityAttempts) {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/webp', quality);
    });
    if (!blob || !(await isWebpBlob(blob))) {
      return { ok: false, reason: 'webp-encoding-unsupported' };
    }
    if (blob.size <= maxBytes) {
      return { ok: true, blob, width, height };
    }
  }

  return { ok: false, reason: 'exceeds-presign-size-limit' };
}

async function processOnMainThreadCanvas(file: Blob): Promise<ProcessImageResult> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return { status: 'server-fallback', reason: 'browser-apis-unavailable' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('decode-failed'));
      image.src = objectUrl;
    });

    const primary = await encodeCanvasVariant(
      img,
      IMAGE_PROCESSOR_CONFIG.PRIMARY_MAX_DIMENSION,
      IMAGE_PROCESSOR_CONFIG.PRIMARY_QUALITY,
      IMAGE_PROCESSOR_CONFIG.PRIMARY_MAX_BYTES,
    );
    if (!primary.ok) {
      return { status: 'server-fallback', reason: primary.reason };
    }

    const thumbnail = await encodeCanvasVariant(
      img,
      IMAGE_PROCESSOR_CONFIG.THUMBNAIL_MAX_DIMENSION,
      IMAGE_PROCESSOR_CONFIG.THUMBNAIL_QUALITY,
      IMAGE_PROCESSOR_CONFIG.THUMBNAIL_MAX_BYTES,
    );
    if (!thumbnail.ok) {
      return { status: 'server-fallback', reason: thumbnail.reason };
    }

    return {
      status: 'ready',
      primary: primary.blob,
      thumbnail: thumbnail.blob,
      width: primary.width,
      height: primary.height,
      primarySizeBytes: primary.blob.size,
      thumbnailSizeBytes: thumbnail.blob.size,
    };
  } catch {
    return { status: 'server-fallback', reason: 'main-thread-decode-failed' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses and converts an image to WebP (primary + thumbnail) locally in a Web Worker.
 * Falls back cleanly to main-thread `<canvas>` when `Worker`/`OffscreenCanvas` are unavailable,
 * or returns `{ status: 'server-fallback' }` when the browser cannot decode the format (e.g. HEIC)
 * or cannot encode genuine WebP (older Safari).
 */
export async function processImageLocally(
  file: Blob,
  options?: ProcessImageOptions,
): Promise<ProcessImageResult> {
  if (options?.signal?.aborted) {
    return { status: 'server-fallback', reason: 'aborted' };
  }

  const worker = getOrCreateWorker();
  if (worker) {
    return processWithWorker(worker, file, options);
  }

  return processOnMainThreadCanvas(file);
}
