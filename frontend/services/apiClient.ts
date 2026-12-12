const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('elektronikpos_token');
}

export function setAuthSession(token: string, user: { id: string; name: string; email: string }) {
  localStorage.setItem('elektronikpos_token', token);
  localStorage.setItem('elektronikpos_user', JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem('elektronikpos_token');
  localStorage.removeItem('elektronikpos_user');
}

export function getStoredUser(): { id: string; name: string; email: string } | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('elektronikpos_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

interface RequestOptions extends RequestInit {
  extraHeaders?: Record<string, string>;
}

export async function apiFetch<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.extraHeaders || {}),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined' && !endpoint.includes('/auth/login')) {
      clearAuthSession();
      window.dispatchEvent(new Event('auth:expired'));
    }
    throw new ApiError(
      json?.message || `Permintaan gagal dengan status ${response.status}`,
      response.status,
      json?.code,
      json?.details || json?.errors
    );
  }

  return json.data as T;
}