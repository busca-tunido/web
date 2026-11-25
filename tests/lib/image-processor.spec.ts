import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeScaledDimensions,
  hasWebpMagicBytes,
  isWebpBlob,
  processImageLocally,
  terminateImageProcessorWorker,
} from '@/lib/image-processor';
import type {
  ImageWorkerRequestMessage,
  ImageWorkerResponseMessage,
} from '@/workers/image-processor.worker';

function makeValidWebpBytes(): Uint8Array<ArrayBuffer> {
  // RIFF + 4-byte size + WEBP + VP8 header
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  ]);
}

function makePngBytes(): Uint8Array<ArrayBuffer> {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
}

type WorkerBehavior = (
  msg: ImageWorkerRequestMessage,
  emitMessage: (response: ImageWorkerResponseMessage) => void,
  emitError: () => void,
) => void;

class MockWorker {
  static behavior: WorkerBehavior | null = null;
  static instances: MockWorker[] = [];

  private readonly messageListeners = new Set<
    (event: MessageEvent<ImageWorkerResponseMessage>) => void
  >();
  private readonly errorListeners = new Set<() => void>();
  public terminated = false;

  constructor() {
    MockWorker.instances.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    if (type === 'message' && typeof listener === 'function') {
      this.messageListeners.add(
        listener as unknown as (event: MessageEvent<ImageWorkerResponseMessage>) => void,
      );
    } else if (type === 'error' && typeof listener === 'function') {
      this.errorListeners.add(listener as unknown as () => void);
    }
  }

  postMessage(message: ImageWorkerRequestMessage): void {
    const emitMessage = (response: ImageWorkerResponseMessage) => {
      const event = { data: response } as MessageEvent<ImageWorkerResponseMessage>;
      for (const listener of this.messageListeners) {
        listener(event);
      }
    };
    const emitError = () => {
      for (const listener of this.errorListeners) {
        listener();
      }
    };
    queueMicrotask(() => {
      MockWorker.behavior?.(message, emitMessage, emitError);
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

describe('image-processor', () => {
  const originalWorker = globalThis.Worker;
  const originalOffscreenCanvas = globalThis.OffscreenCanvas;
  const originalCreateImageBitmap = globalThis.createImageBitmap;

  beforeEach(() => {
    MockWorker.behavior = null;
    MockWorker.instances = [];
    terminateImageProcessorWorker();
  });

  afterEach(() => {
    terminateImageProcessorWorker();
    globalThis.Worker = originalWorker;
    globalThis.OffscreenCanvas = originalOffscreenCanvas;
    globalThis.createImageBitmap = originalCreateImageBitmap;
    vi.restoreAllMocks();
  });

  it('validates RIFF....WEBP magic bytes strictly', async () => {
    const webpBytes = makeValidWebpBytes();
    const pngBytes = makePngBytes();

    expect(hasWebpMagicBytes(webpBytes)).toBe(true);
    expect(hasWebpMagicBytes(pngBytes)).toBe(false);
    expect(hasWebpMagicBytes(new Uint8Array([0x52, 0x49]))).toBe(false);

    const validBlob = new Blob([webpBytes], { type: 'image/webp' });
    const spoofedBlob = new Blob([pngBytes], { type: 'image/webp' });
    const wrongMimeBlob = new Blob([webpBytes], { type: 'image/png' });

    expect(await isWebpBlob(validBlob)).toBe(true);
    expect(await isWebpBlob(spoofedBlob)).toBe(false);
    expect(await isWebpBlob(wrongMimeBlob)).toBe(false);
  });

  it('computes scaled dimensions without upscaling', () => {
    expect(computeScaledDimensions(3200, 2400, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(computeScaledDimensions(2400, 3200, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(computeScaledDimensions(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(computeScaledDimensions(1600, 1067, 400)).toEqual({ width: 400, height: 267 });
  });

  it('compresses images through the Web Worker and returns primary + thumbnail WebP blobs', async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    globalThis.OffscreenCanvas = class {} as unknown as typeof OffscreenCanvas;
    globalThis.createImageBitmap = vi.fn() as unknown as typeof createImageBitmap;

    const primaryBlob = new Blob([makeValidWebpBytes()], { type: 'image/webp' });
    const thumbnailBlob = new Blob([makeValidWebpBytes()], { type: 'image/webp' });

    MockWorker.behavior = (msg, emitMessage) => {
      emitMessage({
        id: msg.id,
        ok: true,
        primaryBlob,
        thumbnailBlob,
        width: 1600,
        height: 1067,
      });
    };

    const file = new File(['raw-jpeg'], 'room.jpg', { type: 'image/jpeg' });
    const result = await processImageLocally(file);

    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.width).toBe(1600);
      expect(result.height).toBe(1067);
      expect(result.primary).toBe(primaryBlob);
      expect(result.thumbnail).toBe(thumbnailBlob);
      expect(result.primarySizeBytes).toBe(primaryBlob.size);
      expect(result.thumbnailSizeBytes).toBe(thumbnailBlob.size);
    }
    expect(MockWorker.instances).toHaveLength(1);
  });

  it('returns server-fallback when the worker signals unsupported WebP encoding or decode failure', async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    globalThis.OffscreenCanvas = class {} as unknown as typeof OffscreenCanvas;
    globalThis.createImageBitmap = vi.fn() as unknown as typeof createImageBitmap;

    MockWorker.behavior = (msg, emitMessage) => {
      emitMessage({
        id: msg.id,
        ok: false,
        fallbackRequired: true,
        reason: 'decode-failed',
      });
    };

    const heicFile = new File(['heic-bytes'], 'iphone.heic', { type: 'image/heic' });
    const result = await processImageLocally(heicFile);

    expect(result).toEqual({
      status: 'server-fallback',
      reason: 'decode-failed',
    });
  });

  it('recovers cleanly with server-fallback if the worker crashes with an error event', async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    globalThis.OffscreenCanvas = class {} as unknown as typeof OffscreenCanvas;
    globalThis.createImageBitmap = vi.fn() as unknown as typeof createImageBitmap;

    MockWorker.behavior = (_msg, _emitMessage, emitError) => {
      emitError();
    };

    const file = new File(['raw'], 'crash.jpg', { type: 'image/jpeg' });
    const result = await processImageLocally(file);

    expect(result).toEqual({
      status: 'server-fallback',
      reason: 'worker-error',
    });
    expect(MockWorker.instances[0]?.terminated).toBe(true);
  });

  it('returns server-fallback immediately when AbortSignal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    const file = new File(['raw'], 'cancel.jpg', { type: 'image/jpeg' });
    const result = await processImageLocally(file, { signal: controller.signal });

    expect(result).toEqual({
      status: 'server-fallback',
      reason: 'aborted',
    });
  });
});
