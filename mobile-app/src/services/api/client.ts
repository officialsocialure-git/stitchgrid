import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL, STORAGE_KEYS } from '@/constants';

export { API_BASE_URL };

type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
};

const getRequestCache = new Map<string, { expiresAt: number; value: unknown }>();
const getRequestInFlight = new Map<string, Promise<unknown>>();

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const method = options.method || 'GET';
  const cacheKey = path;
  if (method === 'GET') {
    const cached = getRequestCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;
    const pending = getRequestInFlight.get(cacheKey);
    if (pending) return pending as Promise<T>;
    const request = apiRequestUncached<T>(path, options).then(value => {
      getRequestCache.set(cacheKey, { value, expiresAt: Date.now() + 4000 });
      return value;
    }).finally(() => getRequestInFlight.delete(cacheKey));
    getRequestInFlight.set(cacheKey, request);
    return request;
  }
  const result = await apiRequestUncached<T>(path, options);
  getRequestCache.clear();
  return result;
}

async function apiRequestUncached<T>(path: string, options: ApiOptions = {}): Promise<T> {
  let token: string | null = null;
  const isPublicAuthRequest = /^\/auth\/(login|signup|google|forgot-password|reset-password)(\/|$)/.test(path);
  if (!isPublicAuthRequest) {
    try {
      token = await SecureStore.getItemAsync(STORAGE_KEYS.TOKEN);
    } catch {}
  }

  let response: Response;
  const controller = options.timeoutMs ? new AbortController() : undefined;
  const timeout = options.timeoutMs
    ? setTimeout(() => controller?.abort(), options.timeoutMs)
    : undefined;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch {
    if (controller?.signal.aborted) {
      throw new Error(`STITCHGRID server did not respond within ${Math.round((options.timeoutMs || 0) / 1000)} seconds. Please try again; if this repeats, the backend needs investigation.`);
    }
    throw new Error('Unable to reach STITCHGRID server. Please check your internet connection and try again.');
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  const payload = await response.json().catch(() => ({}));
  if (response.status === 429) {
    console.warn('[STITCHGRID 429 DIAGNOSTIC]', {
      method: options.method || 'GET',
      endpoint: path.split('?')[0],
      status: response.status,
      errorCode: payload?.error?.code || payload?.code || null,
      message: payload?.error?.message || payload?.message || 'Too Many Requests',
      retryAfter: response.headers.get('retry-after'),
      rateLimit: response.headers.get('ratelimit'),
      rateLimitPolicy: response.headers.get('ratelimit-policy'),
    });
  }
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return (payload?.data !== undefined ? payload.data : payload) as T;
}

export function apiGet<T>(path: string) {
  return apiRequest<T>(path);
}

export function apiPost<T>(path: string, body: unknown, timeoutMs = 45000) {
  return apiRequest<T>(path, { method: 'POST', body, timeoutMs });
}

export function apiPut<T>(path: string, body: unknown) {
  return apiRequest<T>(path, { method: 'PUT', body });
}

export function apiPatch<T>(path: string, body: unknown) {
  return apiRequest<T>(path, { method: 'PATCH', body });
}

export function apiDelete<T>(path: string) {
  return apiRequest<T>(path, { method: 'DELETE' });
}
