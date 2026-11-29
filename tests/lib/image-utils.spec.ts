import { afterEach, describe, expect, it } from 'vitest';
import { shouldBypassImageOptimization, validateImageFile } from '@/lib/image-utils';

describe('shouldBypassImageOptimization', () => {
  const originalStorageBaseUrl = process.env.NEXT_PUBLIC_STORAGE_BASE_URL;

  afterEach(() => {
    if (originalStorageBaseUrl === undefined) {
      Reflect.deleteProperty(process.env, 'NEXT_PUBLIC_STORAGE_BASE_URL');
    } else {
      process.env.NEXT_PUBLIC_STORAGE_BASE_URL = originalStorageBaseUrl;
    }
  });

  it('allows optimization for local paths and the public app host', () => {
    expect(shouldBypassImageOptimization('/logo.svg')).toBe(false);
    expect(shouldBypassImageOptimization('https://buscatunido.vercel.app/og.png')).toBe(false);
  });

  it('loads development uploads and older remote images directly', () => {
    expect(shouldBypassImageOptimization('http://localhost:4000/uploads/photo.webp')).toBe(true);
    expect(shouldBypassImageOptimization('https://legacy.neon.tech/uploads/photo.webp')).toBe(true);
    expect(shouldBypassImageOptimization('https://preview.vercel.app/photo.webp')).toBe(true);
    expect(shouldBypassImageOptimization('https://legacy-api.onrender.com/photo.webp')).toBe(true);
  });

  it('bypasses optimization for empty values, blob/data URLs, non-http protocols, and unknown hosts', () => {
    expect(shouldBypassImageOptimization(undefined)).toBe(true);
    expect(shouldBypassImageOptimization(null)).toBe(true);
    expect(shouldBypassImageOptimization('')).toBe(true);
    expect(shouldBypassImageOptimization('blob:http://localhost:3000/123')).toBe(true);
    expect(shouldBypassImageOptimization('data:image/png;base64,AAAA')).toBe(true);
    expect(shouldBypassImageOptimization('ftp://example.com/file.webp')).toBe(true);
    expect(shouldBypassImageOptimization('https://example.com/photo.webp')).toBe(true);
    expect(shouldBypassImageOptimization('not-a-valid-url')).toBe(true);
  });

  it('explicitly bypasses optimization for Cloudflare R2, Backblaze B2, and custom CDN hosts', () => {
    expect(
      shouldBypassImageOptimization(
        'https://pub-1234567890abcdef.r2.dev/v1/production/pensions/abc.webp',
      ),
    ).toBe(true);
    expect(
      shouldBypassImageOptimization(
        'https://account.r2.cloudflarestorage.com/uploads/v1/production/pensions/abc.webp',
      ),
    ).toBe(true);
    expect(
      shouldBypassImageOptimization(
        'https://f005.backblazeb2.com/file/buscatunido/v1/production/pensions/abc.webp',
      ),
    ).toBe(true);

    process.env.NEXT_PUBLIC_STORAGE_BASE_URL = 'https://media.buscatunido.cl';
    expect(
      shouldBypassImageOptimization(
        'https://media.buscatunido.cl/v1/production/pensions/abc.webp',
      ),
    ).toBe(true);
  });
});

describe('validateImageFile', () => {
  it('accepts standard web formats including WebP and HEIC/HEIF', () => {
    expect(
      validateImageFile(new File(['abc'], 'photo.webp', { type: 'image/webp' })).valid,
    ).toBe(true);
    expect(
      validateImageFile(new File(['abc'], 'iphone.heic', { type: 'image/heic' })).valid,
    ).toBe(true);
    expect(
      validateImageFile(new File(['abc'], 'iphone.heif', { type: 'image/heif' })).valid,
    ).toBe(true);
  });

  it('rejects non-image MIME types and oversized files (> 25 MB)', () => {
    expect(
      validateImageFile(new File(['<svg/>'], 'evil.svg', { type: 'image/svg+xml' })).valid,
    ).toBe(false);
    expect(
      validateImageFile(new File(['hello'], 'doc.pdf', { type: 'application/pdf' })).valid,
    ).toBe(false);

    const oversized = new File([new Uint8Array(10)], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(oversized, 'size', { value: 26 * 1024 * 1024 });
    expect(validateImageFile(oversized).valid).toBe(false);
  });
});
