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


// ── in-memory response cache ─────────────────────────────────────
const apiCache = new Map();
const DEFAULT_TTL_MS = 25000; // 25 seconds cache for analytics, dashboard, weak-areas

export function clearApiCache(prefix = '') {
  if (!prefix) {
    apiCache.clear();
  } else {
    for (const key of apiCache.keys()) {
      if (key.includes(prefix)) apiCache.delete(key);
    }
  }
}

// ── token helpers ────────────────────────────────────────────────
export function getToken()        { return localStorage.getItem('access_token'); }
export function getRefreshToken() { return localStorage.getItem('refresh_token'); }

export function setTokens(access, refresh) {
  clearApiCache();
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
      setTokens(data.access, data.refresh);
      return data.access;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// ── core request ─────────────────────────────────────────────────
async function request(path, options = {}, retry = true) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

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
async function requestForm(path, formData, method = 'PATCH') {
  const token = getToken();
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  // Do NOT set Content-Type — let the browser set the boundary for multipart
  const res = await fetch(`${BASE}${path}`, { method, headers, body: formData });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw body ?? { detail: `HTTP ${res.status}` };
  return body;
}

// ── public API with smart TTL caching ────────────────────────────
const api = {
  get: async (path, options = {}) => {
    // Dynamic endpoints that must never be served stale
    const isVolatile = path.includes('/auth/profile') || path.includes('/auth/notifications');
    const noCache = options?.noCache || isVolatile || false;
    const ttl = options?.ttl || DEFAULT_TTL_MS;
    const cacheKey = `${getToken() || 'anon'}:${path}`;

    if (!noCache && apiCache.has(cacheKey)) {
      const entry = apiCache.get(cacheKey);
      if (Date.now() - entry.time < ttl) {
        return entry.data;
      }
      apiCache.delete(cacheKey);
    }

    const data = await request(path, options);
    if (!noCache && data !== null && data !== undefined) {
      apiCache.set(cacheKey, { data, time: Date.now() });
    }
    return data;
  },
  post: async (path, body, options = {}) => {
    clearApiCache();
    return request(path, { ...options, method: 'POST', body: JSON.stringify(body) });
  },
  put: async (path, body, options = {}) => {
    clearApiCache();
    return request(path, { ...options, method: 'PUT', body: JSON.stringify(body) });
  },
  patch: async (path, body, options = {}) => {
    clearApiCache();
    return request(path, { ...options, method: 'PATCH', body: JSON.stringify(body) });
  },
  delete: async (path, options = {}) => {
    clearApiCache();
    return request(path, { ...options, method: 'DELETE' });
  },
  patchForm: async (path, formData) => {
    clearApiCache();
    return requestForm(path, formData, 'PATCH');
  },
  clearCache: clearApiCache,
  // expose token helpers so AuthContext can use them
  getToken,
  getRefreshToken,
  setTokens,
  clearTokens,
};

export default api;
