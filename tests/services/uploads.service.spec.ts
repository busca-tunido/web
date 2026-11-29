import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isApiSuccess } from '@/lib/api-response';
import { MAX_FALLBACK_IMAGE_BYTES } from '@/lib/image-utils';

const { mockApiPost, mockProcessImageLocally } = vi.hoisted(() => ({
  mockApiPost: vi.fn(),
  mockProcessImageLocally: vi.fn(),
}));

vi.mock('@/lib/api-fetch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-fetch')>();
  return {
    ...actual,
    apiFetch: {
      ...actual.apiFetch,
      POST: mockApiPost,
    },
  };
});

vi.mock('@/lib/image-processor', () => ({
  processImageLocally: mockProcessImageLocally,
}));

import { uploadMultipleFiles, uploadSingleImage } from '@/services/uploads.service';

function makeOkResponse(status = 200): Response {
  return new Response(null, { status });
}

function makeProcessedReady(size = 1024, thumbSize = 256) {
  return {
    status: 'ready' as const,
    primary: new Blob([new Uint8Array(size)], { type: 'image/webp' }),
    thumbnail: new Blob([new Uint8Array(thumbSize)], { type: 'image/webp' }),
    width: 1600,
    height: 1067,
    primarySizeBytes: size,
    thumbnailSizeBytes: thumbSize,
  };
}

describe('uploads.service', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('executes presign -> parallel direct PUT -> verify when local WebP compression succeeds', async () => {
    const file = new File(['jpeg-data'], 'fachada.jpg', { type: 'image/jpeg' });
    const processed = makeProcessedReady(185_000, 24_000);
    mockProcessImageLocally.mockResolvedValue(processed);

    mockApiPost.mockImplementation(async (path: string) => {
      if (path === '/uploads/presign') {
        return {
          data: {
            fileId: '550e8400-e29b-41d4-a716-446655440000',
            primary: {
              key: 'v1/production/pensions/550e8400-e29b-41d4-a716-446655440000.webp',
              uploadUrl: 'https://account.r2.cloudflarestorage.com/uploads/primary-signed',
              publicUrl: 'https://media.buscatunido.cl/v1/production/pensions/550e8400.webp',
              headers: {
                'Content-Type': 'image/webp',
                'Cache-Control': 'public, max-age=31536000, immutable',
              },
            },
            thumbnail: {
              key: 'v1/production/pensions/550e8400-e29b-41d4-a716-446655440000-thumb.webp',
              uploadUrl: 'https://account.r2.cloudflarestorage.com/uploads/thumb-signed',
              publicUrl:
                'https://media.buscatunido.cl/v1/production/pensions/550e8400-thumb.webp',
              headers: {
                'Content-Type': 'image/webp',
                'Cache-Control': 'public, max-age=31536000, immutable',
              },
            },
            expiresInSeconds: 120,
          },
          response: makeOkResponse(200),
        };
      }

      if (path === '/uploads/verify') {
        return {
          data: {
            url: 'https://media.buscatunido.cl/v1/production/pensions/550e8400.webp',
            thumbnailUrl:
              'https://media.buscatunido.cl/v1/production/pensions/550e8400-thumb.webp',
            width: 1600,
            height: 1067,
            format: 'webp',
            size: 185_000,
          },
          response: makeOkResponse(200),
        };
      }

      throw new Error(`Unexpected endpoint: ${path}`);
    });

    vi.mocked(globalThis.fetch).mockResolvedValue(makeOkResponse(200));

    const res = await uploadSingleImage(file);

    expect(isApiSuccess(res)).toBe(true);
    if (isApiSuccess(res)) {
      expect(res.data.url).toBe(
        'https://media.buscatunido.cl/v1/production/pensions/550e8400.webp',
      );
      expect(res.data.format).toBe('webp');
    }

    expect(mockApiPost).toHaveBeenCalledWith(
      '/uploads/presign',
      expect.objectContaining({
        body: {
          contentType: 'image/webp',
          primarySizeBytes: 185_000,
          thumbnailSizeBytes: 24_000,
          width: 1600,
          height: 1067,
        },
      }),
    );

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://account.r2.cloudflarestorage.com/uploads/primary-signed',
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'Content-Type': 'image/webp',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
        body: processed.primary,
      }),
    );
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://account.r2.cloudflarestorage.com/uploads/thumb-signed',
      expect.objectContaining({
        method: 'PUT',
        body: processed.thumbnail,
      }),
    );

    expect(mockApiPost).toHaveBeenCalledWith(
      '/uploads/verify',
      expect.objectContaining({
        body: {
          fileId: '550e8400-e29b-41d4-a716-446655440000',
          width: 1600,
          height: 1067,
          size: 185_000,
        },
      }),
    );
  });

  it('falls back to POST /uploads/images when local processing requires server fallback (e.g. HEIC)', async () => {
    const file = new File(['heic-bytes'], 'photo.heic', { type: 'image/heic' });
    mockProcessImageLocally.mockResolvedValue({
      status: 'server-fallback',
      reason: 'decode-failed',
    });

    mockApiPost.mockResolvedValue({
      data: {
        url: 'https://media.buscatunido.cl/v1/production/pensions/fallback.webp',
        thumbnailUrl: 'https://media.buscatunido.cl/v1/production/pensions/fallback-thumb.webp',
        width: 1200,
        height: 900,
        format: 'webp',
        size: 98_000,
      },
      response: makeOkResponse(201),
    });

    const res = await uploadSingleImage(file);

    expect(isApiSuccess(res)).toBe(true);
    expect(mockApiPost).toHaveBeenCalledTimes(1);
    expect(mockApiPost).toHaveBeenCalledWith('/uploads/images', expect.any(Object));
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('automatically falls back to POST /uploads/images when direct PUT fails (e.g. CORS error)', async () => {
    const file = new File(['jpeg-data'], 'room.jpg', { type: 'image/jpeg' });
    mockProcessImageLocally.mockResolvedValue(makeProcessedReady(80_000, 15_000));

    mockApiPost.mockImplementation(async (path: string) => {
      if (path === '/uploads/presign') {
        return {
          data: {
            fileId: '550e8400-e29b-41d4-a716-446655440001',
            primary: {
              key: 'k1',
              uploadUrl: 'https://r2.example/primary',
              publicUrl: 'https://cdn.example/k1',
              headers: { 'Content-Type': 'image/webp' },
            },
            thumbnail: {
              key: 'k2',
              uploadUrl: 'https://r2.example/thumb',
              publicUrl: 'https://cdn.example/k2',
              headers: { 'Content-Type': 'image/webp' },
            },
            expiresInSeconds: 120,
          },
          response: makeOkResponse(200),
        };
      }
      if (path === '/uploads/images') {
        return {
          data: {
            url: 'https://cdn.example/recovered.webp',
            thumbnailUrl: 'https://cdn.example/recovered-thumb.webp',
            width: 1600,
            height: 1067,
            format: 'webp',
            size: 80_000,
          },
          response: makeOkResponse(201),
        };
      }
      throw new Error(`Unexpected path ${path}`);
    });

    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError('CORS blocked'));

    const res = await uploadSingleImage(file);

    expect(isApiSuccess(res)).toBe(true);
    if (isApiSuccess(res)) {
      expect(res.data.url).toBe('https://cdn.example/recovered.webp');
    }
    expect(mockApiPost).toHaveBeenCalledWith('/uploads/presign', expect.any(Object));
    expect(mockApiPost).toHaveBeenCalledWith('/uploads/images', expect.any(Object));
  });

  it('rejects a file above the multipart limit before sending it to the server', async () => {
    const file = new File([new Uint8Array(MAX_FALLBACK_IMAGE_BYTES + 1)], 'photo.heic', {
      type: 'image/heic',
    });
    mockProcessImageLocally.mockResolvedValue({ status: 'server-fallback', reason: 'decode-failed' });

    await expect(uploadSingleImage(file)).resolves.toMatchObject({
      status: 'error',
      statusCode: 413,
      message: expect.stringContaining('8 MB'),
    });
    expect(mockApiPost).not.toHaveBeenCalled();
  });

  it('does NOT fall back when presign returns 401 unauthorized', async () => {
    const file = new File(['jpeg-data'], 'room.jpg', { type: 'image/jpeg' });
    mockProcessImageLocally.mockResolvedValue(makeProcessedReady());

    mockApiPost.mockResolvedValue({
      error: { message: 'Unauthorized', statusCode: 401 },
      response: makeOkResponse(401),
    });

    const res = await uploadSingleImage(file);

    expect(isApiSuccess(res)).toBe(false);
    if (!isApiSuccess(res)) {
      expect(res.statusCode).toBe(401);
    }
    expect(mockApiPost).toHaveBeenCalledTimes(1);
    expect(mockApiPost).toHaveBeenCalledWith('/uploads/presign', expect.any(Object));
  });

  it('rejects invalid files client-side before touching worker or API', async () => {
    const invalid = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });
    const res = await uploadSingleImage(invalid);

    expect(isApiSuccess(res)).toBe(false);
    if (!isApiSuccess(res)) {
      expect(res.errorType).toBe('VALIDATION_ERROR');
    }
    expect(mockProcessImageLocally).not.toHaveBeenCalled();
    expect(mockApiPost).not.toHaveBeenCalled();
  });

  it('uploads multiple files with bounded concurrency (max 3), preserves order, and reports progress', async () => {
    const files = Array.from(
      { length: 7 },
      (_, i) => new File([`content-${i}`], `photo-${i}.jpg`, { type: 'image/jpeg' }),
    );

    let inFlight = 0;
    let peakInFlight = 0;

    mockProcessImageLocally.mockResolvedValue({
      status: 'server-fallback',
      reason: 'test-fallback',
    });

    mockApiPost.mockImplementation(async (_path: string, opts: { body: FormData }) => {
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);

      const uploaded = opts.body.get('file') as File;
      const idx = Number(uploaded.name.replace(/\D/g, ''));
      // Stagger completion times to prove output order is still strictly preserved
      await new Promise((resolve) => setTimeout(resolve, (7 - idx) * 5));

      inFlight -= 1;
      return {
        data: {
          url: `https://media.buscatunido.cl/photo-${idx}.webp`,
          thumbnailUrl: `https://media.buscatunido.cl/photo-${idx}-thumb.webp`,
          width: 1200,
          height: 800,
          format: 'webp',
          size: 50_000,
        },
        response: makeOkResponse(201),
      };
    });

    const progressEvents: Array<[number, number]> = [];
    const res = await uploadMultipleFiles(files, {
      concurrency: 3,
      onProgress: (completed, total) => progressEvents.push([completed, total]),
    });

    expect(peakInFlight).toBeLessThanOrEqual(3);
    expect(peakInFlight).toBeGreaterThanOrEqual(2);
    expect(progressEvents).toHaveLength(7);
    expect(progressEvents.at(-1)).toEqual([7, 7]);

    expect(isApiSuccess(res)).toBe(true);
    if (isApiSuccess(res)) {
      expect(res.data.urls).toEqual(
        files.map((_, i) => `https://media.buscatunido.cl/photo-${i}.webp`),
      );
    }
  });
});
