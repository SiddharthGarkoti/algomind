/**
 * api.js — thin fetch wrapper that:
 *   - prefixes every request with /api
 *   - attaches the JWT access token
 *   - transparently refreshes the token on 401 and retries once
 *   - on unrecoverable 401 clears tokens and redirects to /
 */

import { API_BASE_URL } from '../config.js';

const cleanBase = (API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');
const BASE = cleanBase ? `${cleanBase}/api` : '/api';


// ── two-tier response cache (RAM + persistent localStorage) ──────
const apiCache = new Map();
const DEFAULT_TTL_MS = 60_000; // 60s RAM cache default
const LS_CACHE_PREFIX = 'algomind_api_cache_v1:';

const PERSISTENT_TTL_RULES = [
  { match: '/analytics/recent-submissions/', ttl: 10 * 60_000 }, // 10 min
  { match: '/analytics/weak-areas/',         ttl: 5 * 60_000 },  // 5 min
  { match: '/analytics/dashboard/',          ttl: 2 * 60_000 },  // 2 min
  { match: '/auth/ai-insight/',              ttl: 15 * 60_000 }, // 15 min
  { match: '/auth/leaderboard/',             ttl: 2 * 60_000 },  // 2 min
  { match: '/community/posts/',              ttl: 2 * 60_000 },  // 2 min
  { match: '/friends/list/',                 ttl: 2 * 60_000 },  // 2 min
  { match: '/auth/friends/online/',          ttl: 30_000 },      // 30s
];

function getPersistentTtl(path) {
  const rule = PERSISTENT_TTL_RULES.find((r) => path.includes(r.match));
  return rule ? rule.ttl : 0;
}

export function clearApiCache(prefix = '') {
  if (!prefix) {
    apiCache.clear();
  } else {
    for (const key of apiCache.keys()) {
      if (key.includes(prefix)) apiCache.delete(key);
    }
  }
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS_CACHE_PREFIX) && (!prefix || k.includes(prefix))) {
        keys.push(k);
      }
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

// ── token helpers ────────────────────────────────────────────────
export function getToken()        { return localStorage.getItem('access_token'); }
export function getRefreshToken() { return localStorage.getItem('refresh_token'); }

function getTokenUserScope() {
  const token = getToken();
  if (!token) return 'anon';
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return String(payload?.user_id || payload?.sub || 'auth');
  } catch {
    return 'auth';
  }
}

export function setTokens(access, refresh, { preserveCache = false } = {}) {
  if (!preserveCache) clearApiCache();
  localStorage.setItem('access_token', access);
  if (refresh) localStorage.setItem('refresh_token', refresh);
}

export function clearTokens() {
  clearApiCache();
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
}

// ── token refresh (deduplicated so parallel 401s share ONE refresh) ──
let refreshPromise = null;

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  const refresh = getRefreshToken();
  if (!refresh) throw Object.assign(new Error('No refresh token'), { authInvalid: true });

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE}/auth/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });

      if (res.status === 401 || res.status === 403) {
        clearTokens();
        throw Object.assign(new Error('Token refresh failed'), { authInvalid: true });
      }

      if (!res.ok) {
        // Transient server error (e.g. Render waking up) — do NOT log the user out
        throw Object.assign(new Error(`Refresh temporarily unavailable (${res.status})`), { authInvalid: false });
      }

      const data = await res.json();
      setTokens(data.access, data.refresh, { preserveCache: true });
      return data.access;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// ── core request (with timeout, cancellation, & transient GET retry) ──
const DEFAULT_TIMEOUT_MS = 20_000;

function _buildAbortSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  const timer = timeoutMs > 0
    ? setTimeout(() => controller.abort(new DOMException('Request timeout', 'TimeoutError')), timeoutMs)
    : null;

  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function request(path, options = {}, retry = true, transientRetries = 1) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const method = (options.method || 'GET').toUpperCase();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { signal, cleanup } = _buildAbortSignal(options.signal, timeoutMs);

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { ...options, headers, signal });
  } catch (err) {
    cleanup();
    if (err?.name === 'TimeoutError') {
      throw { detail: 'Request timed out. Please try again.', isTimeout: true };
    }
    if (err?.name === 'AbortError') {
      throw err;
    }
    if (method === 'GET' && transientRetries > 0) {
      await new Promise((r) => setTimeout(r, 400));
      return request(path, options, retry, transientRetries - 1);
    }
    throw { detail: 'Network error. Please check your connection.', isNetworkError: true };
  }
  cleanup();

  // Retry idempotent GET once on transient gateway/service errors
  if (method === 'GET' && [502, 503, 504].includes(res.status) && transientRetries > 0) {
    await new Promise((r) => setTimeout(r, 400));
    return request(path, options, retry, transientRetries - 1);
  }

  // Attempt a single token refresh on 401
  if (res.status === 401 && retry) {
    // Only try refresh if we actually have a refresh token stored.
    // Without one this is a genuine credential error (wrong password, etc.)
    // — read body first so callers get the real server message.
    if (!getRefreshToken()) {
      const errBody = await res.json().catch(() => null);
      throw errBody ?? { detail: `HTTP ${res.status}` };
    }
    try {
      const newToken = await refreshAccessToken();
      return request(path, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${newToken}` },
      }, false);
    } catch (err) {
      if (err?.authInvalid) {
        clearTokens();
        window.dispatchEvent(new CustomEvent('algomind:auth-expired'));
        throw new Error('Session expired. Please log in again.');
      }
      throw err;
    }
  }

  if (res.status === 204) return null;

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    // Throw the parsed error body so callers can read field-level errors
    throw body ?? { detail: `HTTP ${res.status}` };
  }

  return body;
}

// ── multipart form upload (for avatar etc.) ──────────────────────
async function requestForm(path, formData, method = 'PATCH', retry = true) {
  const token = getToken();
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const { signal, cleanup } = _buildAbortSignal(null, 30_000);
  // Do NOT set Content-Type — let the browser set the boundary for multipart
  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: formData, signal });
  } catch (err) {
    cleanup();
    if (err?.name === 'TimeoutError') throw { detail: 'Upload timed out. Please try again.', isTimeout: true };
    throw { detail: 'Network error. Please check your connection.', isNetworkError: true };
  }
  cleanup();

  if (res.status === 401 && retry && getRefreshToken()) {
    try {
      await refreshAccessToken();
      return requestForm(path, formData, method, false);
    } catch (err) {
      if (err?.authInvalid) {
        clearTokens();
        window.dispatchEvent(new CustomEvent('algomind:auth-expired'));
        throw new Error('Session expired. Please log in again.');
      }
      throw err;
    }
  }

  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw body ?? { detail: `HTTP ${res.status}` };
  return body;
}

// ── public API with two-tier RAM + localStorage TTL caching ──────
const inflightGets = new Map();

const api = {
  get: async (path, options = {}) => {
    const isVolatile = path.includes('/auth/profile') || path.includes('/auth/notifications') || path.includes('/chat/') || path.includes('/challenges/party/') || path.includes('refresh=1');
    const noCache = options?.noCache || isVolatile || false;
    const persistentTtl = getPersistentTtl(path);
    const ttl = options?.ttl || persistentTtl || DEFAULT_TTL_MS;
    const userScope = getTokenUserScope();
    const cacheKey = `${userScope}:${path}`;
    const lsKey = `${LS_CACHE_PREFIX}${userScope}:${path}`;

    if (!noCache) {
      // 1. Check RAM cache (fastest)
      if (apiCache.has(cacheKey)) {
        const entry = apiCache.get(cacheKey);
        if (Date.now() - entry.time < ttl) {
          return entry.data;
        }
        apiCache.delete(cacheKey);
      }

      // 2. Check persistent localStorage cache (survives page reloads)
      if (persistentTtl > 0) {
        try {
          const raw = localStorage.getItem(lsKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.time && Date.now() - parsed.time < persistentTtl) {
              apiCache.set(cacheKey, parsed);
              return parsed.data;
            }
          }
        } catch {}
      }

      // 3. Deduplicate simultaneous identical GET requests
      if (inflightGets.has(cacheKey)) {
        return inflightGets.get(cacheKey);
      }
    }

    const fetchPromise = request(path, options)
      .then((data) => {
        if (!noCache && data !== null && data !== undefined) {
          const entry = { data, time: Date.now() };
          apiCache.set(cacheKey, entry);
          if (persistentTtl > 0) {
            try { localStorage.setItem(lsKey, JSON.stringify(entry)); } catch {}
          }
        }
        return data;
      })
      .finally(() => {
        inflightGets.delete(cacheKey);
      });

    if (!noCache) inflightGets.set(cacheKey, fetchPromise);
    return fetchPromise;
  },
  post: async (path, body, options = {}) => {
    if (!options?.skipClearCache) {
      if (Array.isArray(options?.invalidatePrefixes)) {
        options.invalidatePrefixes.forEach((p) => clearApiCache(p));
      } else {
        clearApiCache();
      }
    }
    return request(path, { ...options, method: 'POST', body: JSON.stringify(body) });
  },
  put: async (path, body, options = {}) => {
    if (Array.isArray(options?.invalidatePrefixes)) {
      options.invalidatePrefixes.forEach((p) => clearApiCache(p));
    } else {
      clearApiCache();
    }
    return request(path, { ...options, method: 'PUT', body: JSON.stringify(body) });
  },
  patch: async (path, body, options = {}) => {
    if (Array.isArray(options?.invalidatePrefixes)) {
      options.invalidatePrefixes.forEach((p) => clearApiCache(p));
    } else {
      clearApiCache();
    }
    return request(path, { ...options, method: 'PATCH', body: JSON.stringify(body) });
  },
  delete: async (path, options = {}) => {
    if (Array.isArray(options?.invalidatePrefixes)) {
      options.invalidatePrefixes.forEach((p) => clearApiCache(p));
    } else {
      clearApiCache();
    }
    return request(path, { ...options, method: 'DELETE' });
  },
  patchForm: async (path, formData) => {
    clearApiCache();
    return requestForm(path, formData, 'PATCH');
  },
  postForm: async (path, formData) => {
    return requestForm(path, formData, 'POST');
  },
  clearCache: clearApiCache,
  // expose token helpers so AuthContext can use them
  getToken,
  getRefreshToken,
  setTokens,
  clearTokens,
};

export default api;
