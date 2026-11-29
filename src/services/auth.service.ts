import { apiFetch, wrapApiResponse } from '@/lib/api-fetch';
import { type ApiResponse, createError, createSuccess, isApiSuccess } from '@/lib/api-response';
import type {
  AuthResponseDto,
  CheckEmailResponseDto,
  LoginDto,
  RegisterDto,
  UserProfileDto,
} from '@/lib/types';

export type AuthSessionDto = Partial<Pick<AuthResponseDto, 'accessToken'>> &
  Pick<AuthResponseDto, 'user'> & {
    token: string;
  };

async function requestSession(
  operation: 'register' | 'login',
  payload: RegisterDto | LoginDto,
  message: string,
): Promise<ApiResponse<AuthSessionDto>> {
  try {
    const response = await fetch(`/api/auth/session/${operation}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const raw: unknown = await response.json().catch(() => undefined);
    const result = wrapApiResponse<AuthSessionDto>(
      { response, ...(response.ok ? { data: raw } : { error: raw }) },
      message,
    );

    if (isApiSuccess(result) && typeof window !== 'undefined') {
      try {
        localStorage.setItem('tunido_token', result.data.token);
        localStorage.setItem('tunido_user', JSON.stringify(result.data.user));
        sessionStorage.removeItem('tunido_guest');
      } catch {}
    }
    return result;
  } catch (error) {
    return createError(message, 0, 'NETWORK_ERROR', error);
  }
}

export function registerUser(payload: RegisterDto): Promise<ApiResponse<AuthSessionDto>> {
  return requestSession('register', payload, 'Error al registrar usuario');
}

export function loginWithCredentials(payload: LoginDto): Promise<ApiResponse<AuthSessionDto>> {
  return requestSession('login', payload, 'Error al iniciar sesión');
}

export async function getCurrentUserProfile(): Promise<
  ApiResponse<UserProfileDto & { token?: string }>
> {
  try {
    const res = await fetch('/api/auth/session/me', {
      method: 'GET',
    });
    const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return createError(
        typeof raw.message === 'string' ? raw.message : 'Error al obtener sesión',
        res.status,
      );
    }
    const data = (raw.data ?? raw) as UserProfileDto & { token?: string };
    if (typeof window !== 'undefined' && data?.id) {
      try {
        localStorage.setItem('tunido_user', JSON.stringify(data));
        if (data.token) {
          localStorage.setItem('tunido_token', data.token);
        }
        sessionStorage.removeItem('tunido_guest');
      } catch {}
    }
    return createSuccess(data, res.status);
  } catch (error) {
    return createError('Error de red al obtener sesión', 0, 'NETWORK_ERROR', error);
  }
}

export async function checkEmailExists(email: string): Promise<ApiResponse<CheckEmailResponseDto>> {
  const result = await apiFetch.GET('/auth/check-email', {
    params: {
      query: { email: email.trim().toLowerCase() },
    },
  });
  return wrapApiResponse<CheckEmailResponseDto>(result, 'Error al verificar correo');
}

export async function logoutSession(): Promise<void> {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    localStorage.removeItem('tunido_token');
    localStorage.removeItem('tunido_user');
    localStorage.removeItem('tunido_favs');
    sessionStorage.removeItem('tunido_guest');
    await fetch('/api/auth/session/logout', {
      method: 'POST',
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export const authService = {
  registerUser,
  loginWithCredentials,
  getCurrentUserProfile,
  checkEmailExists,
  logoutSession,
};
