import type { UserAccount, UserWorkspaceData } from '../types';

const envBase = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  ?.VITE_API_BASE;

export const CLOUD_API_BASE = (
  envBase || 'https://ic-prep.160-236-110-90.sslip.io/api'
).replace(/\/$/, '');

const CLOUD_TOKEN_KEY = 'silicondrill_cloud_token_v1';
const CLOUD_USER_CACHE_KEY = 'silicondrill_cloud_user_v1';

export function getCloudToken(): string | null {
  try {
    return localStorage.getItem(CLOUD_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setCloudToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(CLOUD_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(CLOUD_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

export function getCachedCloudUser(): UserAccount | null {
  try {
    const raw = localStorage.getItem(CLOUD_USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as UserAccount) : null;
  } catch {
    return null;
  }
}

export function setCachedCloudUser(user: UserAccount | null): void {
  try {
    if (user) {
      localStorage.setItem(CLOUD_USER_CACHE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CLOUD_USER_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

export interface AuthResponse {
  ok: true;
  token?: string;
  user: UserAccount;
  workspace: UserWorkspaceData;
  revision: number;
  updatedAt: string;
}

export type ApiResult<T> = T | { ok: false; error: string; status?: number };

async function requestJson<T extends { ok: true }>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    keepalive?: boolean;
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  try {
    const res = await fetch(`${CLOUD_API_BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      keepalive: options.keepalive,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }
    if (!res.ok || parsed.ok === false) {
      return {
        ok: false,
        status: res.status,
        error:
          (typeof parsed.error === 'string' && parsed.error) ||
          `服务器请求失败 (${res.status})`,
      };
    }
    return parsed as unknown as T;
  } catch (err) {
    return {
      ok: false,
      error: `无法连接云端服务器，请检查网络（${err instanceof Error ? err.message : '网络异常'}）`,
    };
  }
}

export function stripApiKeyForCloud(ws: UserWorkspaceData): UserWorkspaceData {
  return {
    ...ws,
    aiConfig: {
      ...ws.aiConfig,
      apiKey: '',
    },
  };
}

export async function cloudRegister(params: {
  username: string;
  password: string;
  displayName?: string;
  targetRole?: string;
  bio?: string;
}): Promise<ApiResult<AuthResponse>> {
  return requestJson<AuthResponse>('/auth/register', {
    method: 'POST',
    body: params,
  });
}

export async function cloudLogin(params: {
  username: string;
  password: string;
}): Promise<ApiResult<AuthResponse>> {
  return requestJson<AuthResponse>('/auth/login', {
    method: 'POST',
    body: params,
  });
}

export async function cloudFetchMe(token: string): Promise<ApiResult<AuthResponse>> {
  return requestJson<AuthResponse>('/auth/me', {
    method: 'GET',
    token,
  });
}

export async function cloudLogout(token: string): Promise<void> {
  await requestJson<{ ok: true }>('/auth/logout', {
    method: 'POST',
    token,
  });
}

export async function cloudUpdateProfile(
  token: string,
  patch: {
    displayName?: string;
    targetRole?: string;
    bio?: string;
    avatarColor?: string;
  }
): Promise<ApiResult<{ ok: true; user: UserAccount }>> {
  return requestJson<{ ok: true; user: UserAccount }>('/profile', {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export async function cloudChangePassword(
  token: string,
  oldPassword: string,
  newPassword: string
): Promise<ApiResult<{ ok: true }>> {
  return requestJson<{ ok: true }>('/auth/change-password', {
    method: 'POST',
    token,
    body: { oldPassword, newPassword },
  });
}

export async function cloudSaveWorkspace(
  token: string,
  workspace: UserWorkspaceData,
  keepalive = false
): Promise<ApiResult<{ ok: true; revision: number; updatedAt: string }>> {
  return requestJson<{ ok: true; revision: number; updatedAt: string }>(
    keepalive ? '/workspace/sync' : '/workspace',
    {
      method: keepalive ? 'POST' : 'PUT',
      token,
      body: { workspace: stripApiKeyForCloud(workspace) },
      keepalive,
    }
  );
}
