import { handleStaticFallback } from './staticDemoBackend';
import type { Role } from './logic/permissions';

export type { Role };

export interface User {
  id: number;
  username: string;
  role: Role;
  role_title: string;
  team: string;
  branch: string;
  avatar_code: string;
}

/**
 * Case record shape (additive): program fields are optional so existing
 * payloads without them remain valid. Program definitions live in
 * ./logic/programs; permission scope in ./logic/permissions.
 */
export interface CaseRecord {
  id: number;
  case_code?: string;
  client_name?: string;
  status?: string;
  program_code?: string;
  program_stage?: string;
  branch?: string;
  priority?: string;
  next_action?: string;
}

const TOKEN_KEY = 'tga_crm_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const isStaticHost = typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');
  if (isStaticHost) {
    return handleStaticFallback(url, options) as Promise<T>;
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json') && res.status === 404) {
    return handleStaticFallback(url, options) as Promise<T>;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
