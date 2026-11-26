import type { AuthResponse, AuthUser } from '@/types/auth';

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const message =
      (payload &&
        typeof payload === 'object' &&
        'message' in payload &&
        (Array.isArray((payload as { message: unknown }).message)
          ? (payload as { message: string[] }).message.join(', ')
          : String((payload as { message: unknown }).message))) ||
      `Request failed with status ${response.status}`;

    throw new ApiError(message, response.status, payload);
  }

  return payload as T;
}

export const authApi = {
  signIn(payload: { email: string; password: string }) {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signUp(payload: Record<string, unknown>) {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signOut(token?: string | null, refreshToken?: string | null) {
    return request<{ success?: boolean; message?: string }>('/auth/logout', {
      method: 'POST',
      token,
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  },

  refresh(refreshToken?: string | null) {
    return request<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  },

  getCurrentUser(token?: string | null) {
    return request<AuthUser | { user: AuthUser }>('/auth/me', {
      method: 'GET',
      token,
    });
  },

  forgotPassword(payload: { email: string }) {
    return request<{ message?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resetPassword(payload: { token: string; password: string }) {
    return request<{ message?: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyEmail(payload: { token: string }) {
    return request<{ message?: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyMfaChallenge(payload: {
    code: string;
    mfaToken?: string;
    challengeId?: string;
  }) {
    return request<AuthResponse>('/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  setupMfa(token?: string | null) {
    return request<{
      secret?: string;
      otpauthUrl?: string;
      qrCodeUrl?: string;
      recoveryCodes?: string[];
    }>('/auth/mfa/setup', {
      method: 'POST',
      token,
    });
  },

  confirmMfaSetup(payload: { code: string; secret?: string }, token?: string | null) {
    return request<{ enabled?: boolean; recoveryCodes?: string[]; message?: string }>(
      '/auth/mfa/enable',
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      },
    );
  },
};