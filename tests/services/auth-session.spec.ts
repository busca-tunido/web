import { Buffer } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/session/login/route';
import { POST as register } from '@/app/api/auth/session/register/route';

vi.mock('@/env', () => ({ env: { API_INTERNAL_URL: 'http://localhost:4000', NODE_ENV: 'test' } }));

const sessionRequest = () => new Request('http://localhost/api/auth/session', {
  method: 'POST',
  body: JSON.stringify({ email: 'student@example.test', password: 'fixture-only' }),
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('session routes', () => {
  it.each([[login, 200], [register, 201]] as const)(
    'limits all session cookies to the JWT expiration',
    async (route, status) => {
      const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 120 })).toString('base64url');
      const accessToken = `header.${payload}.signature`;
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
        success: true,
        statusCode: status,
        data: { accessToken, user: { id: 'student-id', role: 'STUDENT' } },
      }, { status })));

      const response = await route(sessionRequest());
      expect(response.status).toBe(status);
      for (const name of ['tunido_token', 'tunido_role', 'tunido_has_session']) {
        const maxAge = response.cookies.get(name)?.maxAge;
        expect(maxAge).toBeGreaterThan(115);
        expect(maxAge).toBeLessThanOrEqual(120);
      }
      expect(response.cookies.get('tunido_token')?.httpOnly).toBe(true);
    },
  );

  it('passes challenge metadata and cooldown through the proxy without setting a session', async () => {
    const body = { requiresCaptcha: true, retryAfterSeconds: 12 };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, {
      status: 429,
      headers: { 'Retry-After': '12' },
    })));
    const response = await login(sessionRequest());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual(body);
    expect(response.headers.get('retry-after')).toBe('12');
    expect(response.cookies.getAll()).toHaveLength(0);
  });
});
