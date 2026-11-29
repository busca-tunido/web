import { NextResponse } from 'next/server';
import { env } from '@/env';
import type { paths } from '@/lib/api-schema';

type AuthEndpoint = '/auth/login' | '/auth/register';
type LoginResponse = paths['/auth/login']['post']['responses'][200]['content']['application/json'];
type RegisterResponse =
  paths['/auth/register']['post']['responses'][201]['content']['application/json'];

function tokenMaxAge(token: string): number {
  try {
    const payload = token.split('.')[1];
    if (!payload) return 0;
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: unknown;
    };
    return typeof exp === 'number' && Number.isSafeInteger(exp)
      ? Math.max(0, exp - Math.floor(Date.now() / 1000))
      : 0;
  } catch {
    return 0;
  }
}

export async function createSession(
  request: Request,
  endpoint: AuthEndpoint,
): Promise<NextResponse> {
  try {
    const body: unknown = await request.json();
    const headers = new Headers({ 'Content-Type': 'application/json' });
    const clientIp = request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip');
    if (clientIp) headers.set('x-forwarded-for', clientIp);

    const apiRes = await fetch(`${env.API_INTERNAL_URL.replace(/\/+$/, '')}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const raw = (await apiRes.json()) as LoginResponse | RegisterResponse;
    if (!apiRes.ok) {
      const response = NextResponse.json(raw, { status: apiRes.status });
      const retryAfter = apiRes.headers.get('retry-after');
      if (retryAfter) response.headers.set('Retry-After', retryAfter);
      return response;
    }

    const { user, accessToken } = raw.data;
    const maxAge = tokenMaxAge(accessToken);
    if (maxAge === 0 || !user?.id) {
      return NextResponse.json(
        { message: 'La API devolvió una sesión inválida.' },
        { status: 502 },
      );
    }

    const response = NextResponse.json(
      { ...raw, data: { ...raw.data, token: accessToken } },
      { status: apiRes.status },
    );
    const cookieOptions = {
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    } as const;
    response.cookies.set('tunido_token', accessToken, { ...cookieOptions, httpOnly: true });
    response.cookies.set('tunido_role', user.role, cookieOptions);
    response.cookies.set('tunido_has_session', '1', cookieOptions);
    return response;
  } catch {
    return NextResponse.json({ message: 'Error al procesar la sesión.' }, { status: 500 });
  }
}
