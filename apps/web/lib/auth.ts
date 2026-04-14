'use client';

import { useEffect, useState } from 'react';
import { getClientApiUrl } from './public-urls';

export const AUTH_STORAGE_KEY = 'videocdn.accessToken';
const CLIENT_API_URL = getClientApiUrl();
export const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'];
export const MODERATION_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'];
export const UPLOAD_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'UPLOADER'];
export const VIEWER_ROLES = ['VIEWER', 'USER'];

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  roles: Array<{ role: { name: string } }>;
  canUpload: boolean;
  status: string;
};

export type AuthSession = {
  accessToken: string | null;
  email: string | null;
  roles: string[];
  isAuthenticated: boolean;
  hasAdminAccess: boolean;
  hasModeratorAccess: boolean;
  hasUploadAccess: boolean;
  isViewerOnly: boolean;
  primaryRole: string | null;
};

type JwtPayload = {
  email?: string;
  roles?: string[];
};

function parseJwtPayload(token: string): JwtPayload | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) {
      return null;
    }

    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const decoded = JSON.parse(window.atob(padded));
    return decoded;
  } catch {
    return null;
  }
}

function getPrimaryRole(roles: string[]) {
  const priority = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'UPLOADER', 'VIEWER', 'USER'];
  return priority.find((role) => roles.includes(role)) ?? roles[0] ?? null;
}

function buildSession(
  accessToken: string | null,
  email: string | null,
  roles: string[],
  isAuthenticated = Boolean(accessToken),
): AuthSession {
  const hasAdminAccess = roles.some((role) => ADMIN_ROLES.includes(role));
  const hasModeratorAccess = roles.some((role) => MODERATION_ROLES.includes(role));
  const hasUploadAccess = roles.some((role) => UPLOAD_ROLES.includes(role));
  const isViewerOnly =
    roles.length > 0 &&
    roles.every((role) => VIEWER_ROLES.includes(role)) &&
    !hasUploadAccess &&
    !hasModeratorAccess;

  return {
    accessToken,
    email,
    roles,
    isAuthenticated,
    hasAdminAccess,
    hasModeratorAccess,
    hasUploadAccess,
    isViewerOnly,
    primaryRole: getPrimaryRole(roles),
  };
}

export function buildSessionFromUser(user: AuthUser | null | undefined): AuthSession {
  if (!user) {
    return buildSession(null, null, []);
  }

  const roles = user.roles.map((entry) => entry.role.name);
  return buildSession(getStoredAccessToken(), user.email, roles, true);
}

export function getStoredAccessToken() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.localStorage.getItem(AUTH_STORAGE_KEY);
}

export function clearStoredAccessToken() {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function getSessionFromStorage(): AuthSession {
  const accessToken = getStoredAccessToken();
  if (!accessToken || typeof window === 'undefined') {
    return buildSession(null, null, []);
  }

  const payload = parseJwtPayload(accessToken);
  const roles = payload?.roles ?? [];

  return buildSession(accessToken, payload?.email ?? null, roles);
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshSession() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${CLIENT_API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...withAuthHeaders(),
        },
      });

      if (!response.ok) {
        clearStoredAccessToken();
        return false;
      }

      const data = await response.json().catch(() => null);
      if (data?.accessToken) {
        window.localStorage.setItem(AUTH_STORAGE_KEY, data.accessToken);
      }
      return true;
    } catch {
      clearStoredAccessToken();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function fetchWithAuthRetry(input: string, init?: RequestInit, allowRefresh = true) {
  const response = await fetch(input, init);
  if (response.status !== 401 || !allowRefresh) {
    return response;
  }

  const refreshed = await tryRefreshSession();
  if (!refreshed) {
    return response;
  }

  const retriedHeaders =
    init?.headers && typeof Headers !== 'undefined' ? new Headers(init.headers) : new Headers();
  const token = getStoredAccessToken();
  if (token) {
    retriedHeaders.set('Authorization', `Bearer ${token}`);
  } else {
    retriedHeaders.delete('Authorization');
  }

  return fetch(input, {
    ...init,
    headers: retriedHeaders,
  });
}

export function useAuthSession() {
  const [session, setSession] = useState<AuthSession>(buildSession(null, null, []));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    const sync = async () => {
      const storedSession = getSessionFromStorage();
      if (mounted) {
        setSession(storedSession);
      }

      try {
        const response = await fetchWithAuthRetry(`${CLIENT_API_URL}/auth/me`, {
          headers: withAuthHeaders(),
          credentials: 'include',
          cache: 'no-store',
        });

        if (response.ok) {
          const user = (await response.json()) as AuthUser;
          if (mounted) {
            setSession(buildSessionFromUser(user));
          }
        } else if (mounted && !storedSession.accessToken) {
          setSession(buildSession(null, null, []));
        }
      } catch {
        if (mounted && !storedSession.accessToken) {
          setSession(buildSession(null, null, []));
        }
      } finally {
        if (mounted) {
          setReady(true);
        }
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STORAGE_KEY) {
        return;
      }
      void sync();
    };

    void sync();
    window.addEventListener('storage', handleStorage);

    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return {
    session,
    ready,
    refresh: async () => {
      try {
        const user = await fetchCurrentUser();
        setSession(buildSessionFromUser(user));
      } catch {
        setSession(getSessionFromStorage());
      }
    },
  };
}

function withAuthHeaders(init?: HeadersInit) {
  const token = getStoredAccessToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init ?? {}),
  };
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json();
}

export async function clientGet<T>(path: string): Promise<T> {
  const response = await fetchWithAuthRetry(`${CLIENT_API_URL}${path}`, {
    headers: withAuthHeaders(),
    credentials: 'include',
    cache: 'no-store',
  });
  return parseResponse<T>(response);
}

export async function clientPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetchWithAuthRetry(`${CLIENT_API_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...withAuthHeaders(),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  return parseResponse<T>(response);
}

export async function clientPatch<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetchWithAuthRetry(`${CLIENT_API_URL}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...withAuthHeaders(),
    },
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return parseResponse<T>(response);
}

export async function clientDelete<T>(path: string): Promise<T> {
  const response = await fetchWithAuthRetry(`${CLIENT_API_URL}${path}`, {
    method: 'DELETE',
    headers: withAuthHeaders(),
    credentials: 'include',
  });
  return parseResponse<T>(response);
}

export async function fetchCurrentUser() {
  return clientGet<AuthUser>('/users/me');
}

export async function logoutSession() {
  try {
    await fetchWithAuthRetry(`${CLIENT_API_URL}/auth/logout`, {
      method: 'POST',
      headers: withAuthHeaders(),
      credentials: 'include',
    }, false);
  } finally {
    clearStoredAccessToken();
  }
}

export function hasAdminRole(roles: string[]) {
  return roles.some((role) => ADMIN_ROLES.includes(role));
}

export function hasModeratorRole(roles: string[]) {
  return roles.some((role) => MODERATION_ROLES.includes(role));
}

export function hasUploadRole(roles: string[]) {
  return roles.some((role) => UPLOAD_ROLES.includes(role));
}

export function getRoleLabel(roles: string[]) {
  const primaryRole = getPrimaryRole(roles);
  const labels: Record<string, string> = {
    SUPER_ADMIN: 'Суперадминистратор',
    ADMIN: 'Администратор',
    MODERATOR: 'Модератор',
    UPLOADER: 'Загрузчик',
    VIEWER: 'Зритель',
    USER: 'Пользователь',
  };

  return primaryRole ? (labels[primaryRole] ?? primaryRole) : 'Пользователь';
}
