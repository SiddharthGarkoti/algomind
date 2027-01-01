import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../utils/api.js';
import { API_BASE_URL } from '../config.js';

const AuthContext = createContext(null);

function _normalizeProfile(profile) {
  if (profile && typeof profile.streak === 'number' && profile.streak > 100) {
    return { ...profile, streak: 1 };
  }
  return profile;
}

const SYNC_COOLDOWN_MS = 5 * 60 * 1000;
function _triggerBackgroundSync(force = false) {
  try {
    const last = Number(sessionStorage.getItem('algomind_last_sync_ts') || 0);
    if (!force && last && Date.now() - last < SYNC_COOLDOWN_MS) return;
    sessionStorage.setItem('algomind_last_sync_ts', String(Date.now()));
  } catch {}
  api.post('/analytics/sync/', {}, { skipClearCache: true }).catch(() => {});
}

export function AuthProvider({ children }) {
  // Hydrate user profile immediately from localStorage for instant rendering
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // If no access token exists, or if profile is already hydrated from cache, loading is false immediately
  const [loading, setLoading] = useState(() => {
    if (!api.getToken()) return false;
    const saved = localStorage.getItem('user');
    return !saved;
  });

  const [isGuest,      setIsGuest]      = useState(false);
  const [guestHandles, setGuestHandles] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('guest_handles') || '{}'); }
    catch { return {}; }
  });

  // Helper to keep React state and localStorage cache in sync
  const _setUserAndCache = useCallback((profile) => {
    setUser(profile);
    if (profile) {
      try { localStorage.setItem('user', JSON.stringify(profile)); } catch {}
    } else {
      localStorage.removeItem('user');
    }
  }, []);

  // On mount: restore real auth OR restore guest session, and revalidate profile in background
  useEffect(() => {
    const handleExpired = () => {
      api.clearTokens();
      _setUserAndCache(null);
      setLoading(false);
    };
    window.addEventListener('algomind:auth-expired', handleExpired);

    // Restore guest session across page refreshes
    if (sessionStorage.getItem('guest_handles')) {
      setIsGuest(true);
    }

    // If no JWT stored, finalize not loading
    if (!api.getToken()) {
      _setUserAndCache(null);
      setLoading(false);
      return () => window.removeEventListener('algomind:auth-expired', handleExpired);
    }

    // Validate token and refresh cached profile from backend
    api.get('/auth/profile/', { noCache: true })
      .then(p => {
        _setUserAndCache(_normalizeProfile(p));
        _triggerBackgroundSync(false);
      })
      .catch((err) => {
        if (err?.detail?.includes('401') || err?.status === 401) {
          api.clearTokens();
          _setUserAndCache(null);
        }
      })
      .finally(() => setLoading(false));

    return () => window.removeEventListener('algomind:auth-expired', handleExpired);
  }, [_setUserAndCache]);

  // ── helpers ──────────────────────────────────────────────────────
  const _clearGuest = () => {
    sessionStorage.removeItem('guest_handles');
    setIsGuest(false);
    setGuestHandles({});
  };

  // Connect guest handles to an authenticated account
  const promoteGuest = useCallback(async (handles) => {
    const connect = (platform, handle) =>
      api.post('/analytics/connect/', { platform_name: platform, handle }).catch(() => {});
    await Promise.all([
      handles.leetcode   ? connect('leetcode',   handles.leetcode)   : null,
      handles.codeforces ? connect('codeforces', handles.codeforces) : null,
    ].filter(Boolean));
  }, []);

  // ── real login (uses bundled user payload to skip 2nd round-trip) ─
  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login/', { email, password });
    api.setTokens(data.access, data.refresh);
    const rawProfile = data.user || await api.get('/auth/profile/', { noCache: true });
    const profile = _normalizeProfile(rawProfile);
    _setUserAndCache(profile);
    _clearGuest();
    _triggerBackgroundSync(true);
    return profile;
  }, [_setUserAndCache]);

  // ── register ─────────────────────────────────────────────────────
  const register = useCallback(async (username, email, password, password2, otp = '') => {
    const data = await api.post('/auth/register/', { username, email, password, password2, otp });
    api.setTokens(data.access, data.refresh);
    _setUserAndCache(data.user);
    _clearGuest();
    _triggerBackgroundSync(true);
    return data.user;
  }, [_setUserAndCache]);

  // ── OAuth login (called by OAuthCallbackPage) ─────────────────────
  const loginFromOAuth = useCallback(async (access, refresh) => {
    api.setTokens(access, refresh);
    const profile = _normalizeProfile(await api.get('/auth/profile/', { noCache: true }));
    _setUserAndCache(profile);
    _clearGuest();
    _triggerBackgroundSync(true);
    return profile;
  }, [_setUserAndCache]);

  // ── guest login ──────────────────────────────────────────────────
  const loginAsGuest = useCallback((lcHandle, cfHandle) => {
    const handles = { leetcode: lcHandle || '', codeforces: cfHandle || '' };
    sessionStorage.setItem('guest_handles', JSON.stringify(handles));
    setIsGuest(true);
    setGuestHandles(handles);
    return handles;
  }, []);

  // ── logout (0ms instant client sign-out + keepalive server revoke) ──
  const logout = useCallback(() => {
    const refresh = api.getRefreshToken();
    const access = api.getToken();

    // Clear all local auth state immediately (never block UI on network/cold starts)
    api.clearTokens();
    _clearGuest();
    _setUserAndCache(null);
    setLoading(false);

    // Best-effort token blacklist in background; keepalive survives immediate redirect
    if (refresh) {
      try {
        const cleanBase = (API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');
        const url = cleanBase ? `${cleanBase}/api/auth/logout/` : '/api/auth/logout/';
        fetch(url, {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            ...(access ? { Authorization: `Bearer ${access}` } : {}),
          },
          body: JSON.stringify({ refresh }),
        }).catch(() => {});
      } catch {
        /* best-effort */
      }
    }

    window.location.replace('/');
  }, [_setUserAndCache]);

  // ── update user globally ─────────────────────────────────────────
  const updateUser = useCallback((data) => {
    setUser(prev => {
      const next = prev ? { ...prev, ...data } : prev;
      if (next) {
        try { localStorage.setItem('user', JSON.stringify(next)); } catch {}
      }
      return next;
    });
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      isGuest,
      guestHandles,
      isAuthenticated: !!user,
      hasAccess: !!user || isGuest,
      login,
      register,
      loginFromOAuth,
      loginAsGuest,
      promoteGuest,
      logout,
      updateUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
