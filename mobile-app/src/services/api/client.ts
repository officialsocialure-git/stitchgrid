import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL, STORAGE_KEYS } from '@/constants';
import {
  markRealtimeAuthExpired,
  markRealtimeNetworkReachable,
} from '@/services/realtime';

export { API_BASE_URL };

export type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
  ttlMs?: number;
  bypassCache?: boolean;
  retries?: number;
};

type CacheEntry = { expiresAt: number; value: unknown };

const MAX_CACHE_ENTRIES = 120;
const DEFAULT_GET_TIMEOUT_MS = 25000;
const getRequestCache = new Map<string, CacheEntry>();
const getRequestInFlight = new Map<string, Promise<unknown>>();

function defaultTtlForPath(path: string): number {
  const clean = path.split('?')[0];
  if (/^\/(marketplace-categories|products\/filters|categories\/hub-summary|banners)/.test(clean)) {
    return 60000;
  }
  if (/^\/(products|suppliers|trendy-collections|reels\/feed)/.test(clean)) {
    return 15000;
  }
  return 6000;
}

function setCachedEntry(key: string, value: unknown, ttlMs: number) {
  if (ttlMs <= 0) return;
  if (getRequestCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = getRequestCache.keys().next().value;
    if (firstKey) getRequestCache.delete(firstKey);
  }
  getRequestCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function invalidateCacheByMutationPath(path: string) {
  const clean = path.split('?')[0];
  // Analytics pings must never blow away catalog/category caches.
  if (/^\/reels\/[^/]+\/events$/.test(clean)) return;

  const prefixes: string[] = [];
  if (clean.startsWith('/cart')) prefixes.push('/cart');
  else if (clean.startsWith('/rfqs') || clean.startsWith('/quotations')) {
    prefixes.push('/rfqs', '/quotations', '/notifications');
  } else if (clean.startsWith('/purchase-orders')) {
    prefixes.push('/purchase-orders', '/payments', '/samples', '/conversations', '/notifications');
  } else if (clean.startsWith('/payments')) {
    prefixes.push('/payments', '/purchase-orders', '/samples', '/notifications');
  } else if (clean.startsWith('/samples')) {
    prefixes.push('/samples', '/purchase-orders', '/payments', '/notifications');
  } else if (clean.startsWith('/notifications')) {
    prefixes.push('/notifications');
  } else if (clean.startsWith('/conversations')) {
    prefixes.push('/conversations');
  } else if (clean.startsWith('/wishlist') || clean.startsWith('/favorites') || clean.startsWith('/product-favorites')) {
    prefixes.push('/wishlist', '/favorites', '/product-favorites', '/products');
  } else if (clean.startsWith('/catalog-items') || clean.startsWith('/business-') || clean.startsWith('/suppliers')) {
    prefixes.push('/catalog-items', '/products', '/suppliers', '/auth/me');
  } else if (clean.startsWith('/auth')) {
    getRequestCache.clear();
    return;
  } else {
    // Unknown mutation: invalidate volatile keys while retaining static catalog/banner lookups.
    for (const key of getRequestCache.keys()) {
      const urlPart = key.split('|')[1] || '';
      if (!/^\/(marketplace-categories|products\/filters|banners)/.test(urlPart)) {
        getRequestCache.delete(key);
      }
    }
    return;
  }

  for (const key of getRequestCache.keys()) {
    const urlPart = key.split('|')[1] || '';
    if (prefixes.some((prefix) => urlPart.startsWith(prefix))) {
      getRequestCache.delete(key);
    }
  }
}

export function clearApiCache() {
  getRequestCache.clear();
  getRequestInFlight.clear();
}

export function invalidateApiCache(prefix: string) {
  for (const key of getRequestCache.keys()) {
    const urlPart = key.split('|')[1] || '';
    if (urlPart.startsWith(prefix)) getRequestCache.delete(key);
  }
}

async function resolveAuthContext(path: string): Promise<{ token: string | null; scope: string }> {
  const isPublicAuthRequest = /^\/auth\/(login|signup|google|forgot-password|reset-password)(\/|$)/.test(path);
  if (isPublicAuthRequest) return { token: null, scope: 'public' };
  try {
    const token = await SecureStore.getItemAsync(STORAGE_KEYS.TOKEN);
    const scope = token ? token.slice(-12) : 'anon';
    return { token, scope };
  } catch {
    return { token: null, scope: 'anon' };
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const method = options.method || 'GET';
  if (method === 'GET') {
    const { token, scope } = await resolveAuthContext(path);
    const cacheKey = `${scope}|${path}`;
    const ttlMs = options.ttlMs ?? defaultTtlForPath(path);

    if (!options.bypassCache) {
      const cached = getRequestCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value as T;
      }
    }

    // Do not share an abort-scoped request across unrelated callers.
    if (!options.signal) {
      const pending = getRequestInFlight.get(cacheKey);
      if (pending) return pending as Promise<T>;
    }

    const request = executeWithRetry<T>(path, options, token)
      .then((value) => {
        if (ttlMs > 0) setCachedEntry(cacheKey, value, ttlMs);
        return value;
      })
      .finally(() => {
        if (!options.signal) getRequestInFlight.delete(cacheKey);
      });

    if (!options.signal) {
      getRequestInFlight.set(cacheKey, request);
    }
    return request;
  }

  const { token } = await resolveAuthContext(path);
  const result = await apiRequestUncached<T>(path, options, token);
  invalidateCacheByMutationPath(path);
  return result;
}

async function executeWithRetry<T>(path: string, options: ApiOptions, token: string | null): Promise<T> {
  const maxRetries = options.retries ?? (options.method && options.method !== 'GET' ? 0 : 1);
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (options.signal?.aborted) {
      const err = new Error('Request cancelled');
      err.name = 'AbortError';
      throw err;
    }
    try {
      return await apiRequestUncached<T>(path, options, token);
    } catch (error: any) {
      lastError = error;
      if (error?.name === 'AbortError') throw error;
      const statusCode = Number(error?.statusCode || 0);
      const isRetryableHttp = statusCode >= 502 && statusCode <= 504;
      const isNetworkError = statusCode === 0;
      if (attempt < maxRetries && (isRetryableHttp || isNetworkError)) {
        const jitter = Math.floor(Math.random() * 250);
        await sleep(400 * (attempt + 1) + jitter);
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

async function apiRequestUncached<T>(
  path: string,
  options: ApiOptions,
  token: string | null,
): Promise<T> {
  const method = options.method || 'GET';
  const timeoutMs = options.timeoutMs ?? (method === 'GET' ? DEFAULT_GET_TIMEOUT_MS : 45000);
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      const err = new Error('Request cancelled');
      err.name = 'AbortError';
      throw err;
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeout = timeoutMs > 0
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : undefined;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });
    markRealtimeNetworkReachable(true);
  } catch {
    if (options.signal?.aborted) {
      const err = new Error('Request cancelled');
      err.name = 'AbortError';
      throw err;
    }
    if (timedOut) {
      const timeoutErr = new Error(
        `STITCHGRID server did not respond within ${Math.round(timeoutMs / 1000)} seconds. Please try again; if this repeats, the backend needs investigation.`,
      ) as Error & { statusCode?: number };
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    markRealtimeNetworkReachable(false);
    const netErr = new Error(
      'Unable to reach STITCHGRID server. Please check your internet connection and try again.',
    ) as Error & { statusCode?: number };
    netErr.statusCode = 0;
    throw netErr;
  } finally {
    if (timeout) clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  const payload = await response.json().catch(() => ({}));
  if (response.status === 429) {
    console.warn('[STITCHGRID 429 DIAGNOSTIC]', {
      method,
      endpoint: path.split('?')[0],
      status: response.status,
      errorCode: payload?.error?.code || payload?.code || null,
      message: payload?.error?.message || payload?.message || 'Too Many Requests',
      retryAfter: response.headers.get('retry-after'),
      rateLimit: response.headers.get('ratelimit'),
      rateLimitPolicy: response.headers.get('ratelimit-policy'),
    });
  }
  if (response.status === 401 && token && !/^\/auth\//.test(path)) {
    markRealtimeAuthExpired();
  }
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || `Request failed (${response.status})`;
    const apiErr = new Error(message) as Error & { statusCode?: number };
    apiErr.statusCode = response.status;
    throw apiErr;
  }

  return (payload?.data !== undefined ? payload.data : payload) as T;
}

export function apiGet<T>(path: string, options: Omit<ApiOptions, 'method' | 'body'> = {}) {
  return apiRequest<T>(path, { ...options, method: 'GET' });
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
