/**
 * hooks/useAlgoMindExtension.js
 *
 * Anti-spoof extension detection (externally_connectable pinned to the official
 * Chrome Web Store ID in production), challenge lifecycle dispatchers, and
 * real-time heartbeat / backend pulse monitoring.
 */

import { useState, useEffect, useRef } from 'react';
import api, { getToken } from '../utils/api';
import { API_BASE_URL } from '../config.js';

export const OFFICIAL_EXTENSION_ID = 'lfpemlimminiefikoofinbldcjoalbib';

const PING_TIMEOUT_MS   = 1500;
const PULSE_INTERVAL_MS = 5000;

function isLocalDevHost() {
  if (typeof window === 'undefined') return false;
  const h = (window.location.hostname || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1';
}

function getCleanApiBase() {
  return (API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');
}

/**
 * Send a message directly to the signed Chrome Web Store extension via
 * externally_connectable. Unpacked clones / DevTools spoofs CANNOT match this ID.
 */
function sendToOfficialExtension(payload, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const rt = typeof window !== 'undefined' ? window.chrome?.runtime : null;
    if (!rt || typeof rt.sendMessage !== 'function') {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      rt.sendMessage(OFFICIAL_EXTENSION_ID, payload, (response) => {
        if (rt.lastError) { finish(null); return; }
        finish(response || null);
      });
    } catch {
      finish(null);
    }
  });
}

// ── Extension detection ───────────────────────────────────────────────────────
export function useAlgoMindExtension() {
  const [extensionInstalled,   setExtensionInstalled]   = useState(false);
  const [checking,             setChecking]             = useState(true);
  const [extensionInvalidated, setExtensionInvalidated] = useState(false);

  useEffect(() => {
    let active = true;

    async function verify() {
      // 1. Primary anti-spoof verification: direct externally_connectable ping
      //    pinned strictly to OFFICIAL_EXTENSION_ID.
      const resp = await sendToOfficialExtension({ type: 'ALGOMIND_PING' }, PING_TIMEOUT_MS);
      if (!active) return;

      if (resp?.installed === true && resp?.verified === true && resp?.id === OFFICIAL_EXTENSION_ID) {
        setExtensionInstalled(true);
        setChecking(false);
        return;
      }

      // 2. Production NEVER trusts DOM sentinels or window.postMessage spoofs.
      if (!isLocalDevHost()) {
        setExtensionInstalled(false);
        setChecking(false);
        return;
      }

      // 3. Local dev fallback ONLY (allows testing unpacked AlgoMind-Extension on localhost).
      if (document.getElementById('__algomind_extension_installed__')) {
        setExtensionInstalled(true);
        setChecking(false);
        return;
      }

      let resolved = false;
      const timer = setTimeout(() => {
        if (resolved || !active) return;
        resolved = true;
        window.removeEventListener('message', onMessage);
        setExtensionInstalled(false);
        setChecking(false);
      }, PING_TIMEOUT_MS);

      function onMessage(event) {
        if (event.source !== window) return;
        if (event.data?.type === 'ALGOMIND_PONG') {
          if (resolved || !active) return;
          resolved = true;
          clearTimeout(timer);
          window.removeEventListener('message', onMessage);
          setExtensionInstalled(true);
          setChecking(false);
        }
      }

      window.addEventListener('message', onMessage);
      window.postMessage({ type: 'ALGOMIND_PING' }, '*');
    }

    verify();
    return () => { active = false; };
  }, []);

  // Detect when the extension context is invalidated (toggled OFF then ON mid-session)
  useEffect(() => {
    function onInvalidated(event) {
      if (event.source !== window) return;
      if (event.data?.type === 'ALGOMIND_EXTENSION_INVALIDATED') {
        setExtensionInvalidated(true);
        setExtensionInstalled(false);
      }
    }
    window.addEventListener('message', onInvalidated);
    return () => window.removeEventListener('message', onInvalidated);
  }, []);

  return { extensionInstalled, checking, extensionInvalidated };
}

// ── Lifecycle dispatchers ──────────────────────────────────────────────────────
export function dispatchChallengeStart(partyCode, maxStrikes = 3) {
  const payload = {
    type: 'ALGOMIND_CHALLENGE_START',
    partyCode,
    maxStrikes,
    apiBase: getCleanApiBase(),
    token: getToken() || '',
  };
  sendToOfficialExtension(payload, 1000).then((resp) => {
    if (!resp?.ok && isLocalDevHost()) {
      window.postMessage(payload, '*');
    }
  });
}

export function dispatchChallengeEnd(partyCode = null) {
  const payload = { type: 'ALGOMIND_CHALLENGE_END', partyCode };
  sendToOfficialExtension(payload, 1000).then((resp) => {
    if (!resp?.ok && isLocalDevHost()) {
      window.postMessage(payload, '*');
    }
  });
}

// Request privacy-safe challenge telemetry counters (no key values) for a problem slug.
export async function requestChallengeTelemetry(slug) {
  if (!slug) return null;

  // 1. Direct externally_connectable query (cannot be forged by page postMessage)
  const extResp = await sendToOfficialExtension({ type: 'ALGOMIND_GET_CHALLENGE_TELEMETRY', slug }, 400);
  if (extResp?.ok) return extResp.telemetry || null;

  // 2. Local dev fallback only
  if (!isLocalDevHost()) return null;

  return new Promise((resolve) => {
    const requestId = `tel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener('message', onMsg);
      resolve(val);
    };
    const onMsg = (event) => {
      if (event.source !== window) return;
      if (event.data?.type === 'ALGOMIND_TELEMETRY_DATA' && event.data?.requestId === requestId) {
        finish(event.data.telemetry || null);
      }
    };
    const timer = setTimeout(() => finish(null), 300);
    window.addEventListener('message', onMsg);
    try {
      window.postMessage({ type: 'ALGOMIND_REQUEST_TELEMETRY', slug, requestId }, '*');
    } catch {
      finish(null);
    }
  });
}

// ── Extension event listener ───────────────────────────────────────────────────
export function listenToExtension(callback) {
  function handler(event) {
    if (event.source !== window) return;
    const { type } = event.data || {};
    if (!type || !type.startsWith('ALGOMIND_')) return;
    callback(event.data);
  }
  window.addEventListener('message', handler);
  return () => window.removeEventListener('message', handler);
}

// ── Backend pulse & official extension liveness check ─────────────────────────
// In production, the OFFICIAL extension's background.js sends authenticated
// nonce pulses directly to POST /party/<code>/pulse/ (Origin: chrome-extension://...).
// This hook refreshes the token for background.js and verifies live state directly
// via externally_connectable — if the extension is killed/disabled/spoofed for >5s,
// calls onExtensionOff.
export function useExtensionPulse(partyCode, enabled, onExtensionOff) {
  const intervalRef      = useRef(null);
  const lastHeartbeatRef = useRef(Date.now());
  const heartbeatWatcher = useRef(null);
  const HEARTBEAT_TIMEOUT_MS = 5000;

  useEffect(() => {
    if (!enabled || !partyCode) return;

    const localDev = isLocalDevHost();
    lastHeartbeatRef.current = Date.now();

    async function verifyAndRefresh() {
      const apiBase = getCleanApiBase();
      const token = getToken() || '';

      // 1. Verify official extension directly via externally_connectable
      const stateResp = await sendToOfficialExtension({ type: 'ALGOMIND_STATE_REQUEST' }, 1200);
      if (stateResp?.ok && stateResp?.id === OFFICIAL_EXTENSION_ID && stateResp?.state?.active) {
        lastHeartbeatRef.current = Date.now();
        // Keep background.js pulse JWT fresh if rotated
        if (token && apiBase) {
          sendToOfficialExtension({ type: 'ALGOMIND_SET_PULSE_AUTH', apiBase, token }, 600);
        }
        return;
      }

      // 2. Local dev fallback (unpacked extension on localhost)
      if (localDev) {
        try {
          const res = await api.post(`/challenges/party/${partyCode}/pulse/`, { source: 'dev_web' });
          if (res.alive === false) { clearInterval(intervalRef.current); return; }
        } catch {}
        return;
      }

      // 3. In production, failure to respond from OFFICIAL_EXTENSION_ID = missing/disabled/spoofed
      if (Date.now() - lastHeartbeatRef.current > HEARTBEAT_TIMEOUT_MS && onExtensionOff) {
        clearInterval(intervalRef.current);
        clearInterval(heartbeatWatcher.current);
        onExtensionOff('Official AlgoMind FP extension disconnected or unverified');
      }
    }

    verifyAndRefresh();
    intervalRef.current = setInterval(verifyAndRefresh, PULSE_INTERVAL_MS);

    function onHeartbeat(event) {
      if (!localDev) return; // production trusts only externally_connectable, never postMessage
      if (event.source !== window) return;
      if (event.data?.type === 'ALGOMIND_HEARTBEAT') {
        lastHeartbeatRef.current = Date.now();
      }
    }
    window.addEventListener('message', onHeartbeat);

    heartbeatWatcher.current = setInterval(() => {
      const elapsed = Date.now() - lastHeartbeatRef.current;
      if (elapsed > HEARTBEAT_TIMEOUT_MS && onExtensionOff) {
        clearInterval(intervalRef.current);
        clearInterval(heartbeatWatcher.current);
        window.removeEventListener('message', onHeartbeat);
        onExtensionOff('Extension disabled or closed — heartbeat lost (5s)');
      }
    }, 1000);

    return () => {
      clearInterval(intervalRef.current);
      clearInterval(heartbeatWatcher.current);
      window.removeEventListener('message', onHeartbeat);
    };
  }, [enabled, partyCode]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ── Backend strike reporter ────────────────────────────────────────────────────
export async function reportStrikeToBackend(partyCode, reason) {
  try {
    return await api.post(`/challenges/party/${partyCode}/strike/`, { reason });
  } catch {
    return null;
  }
}
