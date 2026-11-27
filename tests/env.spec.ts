import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '@/env';

describe('Environment validation (env.ts)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('should export validated and strictly typed environment variables', () => {
    expect(env.NEXT_PUBLIC_API_URL).toBeDefined();
    expect(typeof env.NEXT_PUBLIC_API_URL).toBe('string');
    expect(env.NEXT_PUBLIC_API_URL.length).toBeGreaterThan(0);

    expect(env.NEXT_PUBLIC_APP_URL).toBeDefined();
    expect(typeof env.NEXT_PUBLIC_APP_URL).toBe('string');
    expect(env.NEXT_PUBLIC_APP_URL).toMatch(/^https?:\/\//);

    expect(typeof env.NEXT_PUBLIC_CARTO_API_KEY).toBe('string');
    expect(typeof env.NEXT_PUBLIC_STORAGE_BASE_URL).toBe('string');
  });

  it('should prevent client-side access to server-only variables', () => {
    expect(() => env.API_INTERNAL_URL).toThrow(
      'API_INTERNAL_URL is a server-only environment variable and cannot be accessed on the client.',
    );
  });

  it('should accept empty or omitted NEXT_PUBLIC_STORAGE_BASE_URL', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_STORAGE_BASE_URL', '');
    const emptyResult = await import('@/env');
    expect(emptyResult.env.NEXT_PUBLIC_STORAGE_BASE_URL).toBe('');

    vi.resetModules();
    delete process.env.NEXT_PUBLIC_STORAGE_BASE_URL;
    const omittedResult = await import('@/env');
    expect(omittedResult.env.NEXT_PUBLIC_STORAGE_BASE_URL).toBe('');
  });

  it('should accept a valid HTTPS URL for NEXT_PUBLIC_STORAGE_BASE_URL', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_STORAGE_BASE_URL', 'https://media.buscatunido.cl');
    const result = await import('@/env');
    expect(result.env.NEXT_PUBLIC_STORAGE_BASE_URL).toBe('https://media.buscatunido.cl');
  });

  it('should reject an invalid URL for NEXT_PUBLIC_STORAGE_BASE_URL', async () => {
    vi.resetModules();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('NEXT_PUBLIC_STORAGE_BASE_URL', 'not-a-valid-url');
    await expect(import('@/env')).rejects.toThrow(
      'NEXT_PUBLIC_STORAGE_BASE_URL: NEXT_PUBLIC_STORAGE_BASE_URL must be a valid URL',
    );
  });
});
