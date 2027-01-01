/**
 * content/algomind.js — AlgoMind Bridge Content Script
 *
 * Runs on the AlgoMind web app domain.
 * Bridges postMessage events from the React app ↔ extension background service worker.
 * Also injects a hidden DOM sentinel so the React app can detect extension presence.
 */

const DEBUG = false; // Set to true for local development
const log = (...args) => DEBUG && console.log('[AlgoMind CS]', ...args);

// ─── 1. Inject Extension Sentinel (for React detection) ────────────────────────
const sentinel = document.createElement('div');
sentinel.id = '__algomind_extension_installed__';
sentinel.style.display = 'none';
sentinel.setAttribute('data-version', '1.2.0');
document.documentElement.appendChild(sentinel);
log('Sentinel injected for React detection.');

// ─── 2. Listen for postMessage from React App ──────────────────────────────────
function safeSendToBackground(message, label) {
  try {
    chrome.runtime.sendMessage(message, (response) => {
      // chrome.runtime.lastError is set if the extension context is invalidated
      // (e.g. user toggled extension OFF then ON — content script is now orphaned)
      if (chrome.runtime.lastError) {
        log('Extension context invalidated:', chrome.runtime.lastError.message);
        // Notify the React app so it can prompt a page reload
        window.postMessage({ type: 'ALGOMIND_EXTENSION_INVALIDATED' }, '*');
        return;
      }
      log(`BG response (${label}):`, response);
    });
  } catch (e) {
    // sendMessage itself throws if the context is gone
    log('sendMessage threw — context invalidated:', e.message);
    window.postMessage({ type: 'ALGOMIND_EXTENSION_INVALIDATED' }, '*');
  }
}

window.addEventListener('message', (event) => {
  // Only accept messages from the same origin
  if (event.source !== window) return;

  const { type } = event.data || {};
  if (!type || !type.startsWith('ALGOMIND_')) return;

  log('Received postMessage from app:', event.data);

  switch (type) {
    case 'ALGOMIND_CHALLENGE_START':
      safeSendToBackground(
        {
          type: 'ALGOMIND_CHALLENGE_START',
          partyCode: event.data.partyCode,
          maxStrikes: event.data.maxStrikes,
          apiBase: event.data.apiBase || '',
          token: event.data.token || '',
        },
        'start'
      );
      break;

    case 'ALGOMIND_SET_PULSE_AUTH':
      safeSendToBackground(
        {
          type: 'ALGOMIND_SET_PULSE_AUTH',
          apiBase: event.data.apiBase || '',
          token: event.data.token || '',
        },
        'pulse-auth'
      );
      break;

    case 'ALGOMIND_CHALLENGE_END':
      safeSendToBackground({ type: 'ALGOMIND_CHALLENGE_END', partyCode: event.data.partyCode || null }, 'end');
      break;

    case 'ALGOMIND_PING':
      // React app is checking if the extension is installed — respond with runtime ID
      try {
        chrome.runtime.sendMessage({ type: 'ALGOMIND_PING' }, (resp) => {
          if (chrome.runtime.lastError) return;
          window.postMessage({
            type: 'ALGOMIND_PONG',
            installed: true,
            id: resp?.id || chrome.runtime.id,
            version: resp?.version || '1.2.0',
          }, '*');
        });
      } catch {}
      break;

    case 'ALGOMIND_TRACK_SOLVE':
      safeSendToBackground(
        {
          type: 'ALGOMIND_TRACK_SOLVE',
          slug: event.data.slug,
          title: event.data.title,
          url: event.data.url,
          platform: event.data.platform || 'leetcode',
          source: event.data.source || 'dashboard',
        },
        'track-solve'
      );
      break;

    case 'ALGOMIND_CONSUME_PENDING_ACCEPTED':
      flushPendingAccepted();
      break;

    case 'ALGOMIND_CONSUME_SILENT_SOLVED':
      flushSilentSolved();
      break;

    case 'ALGOMIND_REQUEST_TELEMETRY':
      try {
        chrome.runtime.sendMessage(
          { type: 'ALGOMIND_GET_CHALLENGE_TELEMETRY', slug: event.data.slug || '' },
          (response) => {
            if (chrome.runtime.lastError) return;
            window.postMessage({
              type: 'ALGOMIND_TELEMETRY_DATA',
              requestId: event.data.requestId || null,
              slug: event.data.slug || '',
              telemetry: response?.telemetry || null,
            }, '*');
          }
        );
      } catch { }
      break;

    default:
      break;
  }
});

function flushPendingAccepted() {
  try {
    chrome.runtime.sendMessage({ type: 'ALGOMIND_CONSUME_PENDING_ACCEPTED' }, (response) => {
      if (chrome.runtime.lastError) return;
      const items = response?.items || [];
      for (const item of items) {
        window.postMessage(item, '*');
      }
    });
  } catch { }
}

function flushSilentSolved() {
  try {
    chrome.runtime.sendMessage({ type: 'ALGOMIND_CONSUME_SILENT_SOLVED' }, (response) => {
      if (chrome.runtime.lastError) return;
      const slugs = response?.slugs || [];
      if (slugs.length > 0) {
        window.postMessage({ type: 'ALGOMIND_SILENT_SOLVED_SYNC', slugs }, '*');
      }
    });
  } catch { }
}

// React explicitly sends ALGOMIND_CONSUME_PENDING_ACCEPTED after mounting its listener
// so queued events are never popped and dropped before React is ready.

// ─── 3. Forward Background → React App Messages ────────────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  log('Forwarding BG message to React:', msg);
  // Relay to the web app via postMessage
  window.postMessage(msg, '*');
});

// ─── 4. Respond to direct runtime pings (for popup) ───────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'ALGOMIND_PING') {
    sendResponse({ type: 'ALGOMIND_PONG', installed: true });
  }
});

// ─── 5. Active-Challenge AI Browser & Side-Panel Guard (AlgoMind Tab) ──────────
const AI_BROWSER_PATTERNS = [
  { name: 'Perplexity Comet', re: /\bcomet\b/i },
  { name: 'ChatGPT Atlas', re: /\bchatgpt[\s_-]*atlas\b/i },
  { name: 'Dia Browser', re: /\bdia\/\d|\bdiabrowser\b/i },
  { name: 'Fellou AI Browser', re: /\bfellou\b/i },
  { name: 'Strawberry AI Browser', re: /\bstrawberry\b/i },
  { name: 'SigmaOS', re: /\bsigmaos\b/i },
];

let lastAiBrowserStrikeAt = 0;

function detectAiBrowserOnApp() {
  try {
    const ua = navigator.userAgent || '';
    const brands = Array.isArray(navigator.userAgentData?.brands)
      ? navigator.userAgentData.brands.map((b) => b?.brand || '').join(' ')
      : '';
    const combined = `${ua} ${brands}`;
    for (const entry of AI_BROWSER_PATTERNS) {
      if (entry.re.test(combined)) return entry.name;
    }
  } catch { }
  return null;
}

function checkAiBrowserDuringChallenge() {
  if (!chrome.runtime?.id) return;
  try {
    chrome.storage.local.get('algomind_state', (data) => {
      if (chrome.runtime.lastError) return;
      const s = data?.algomind_state;
      const isActive = Boolean(
        s?.active === true &&
        s?.partyCode &&
        s?.lastHeartbeat &&
        (Date.now() - s.lastHeartbeat < 30_000)
      );
      if (!isActive) return;
      const aiBrowser = detectAiBrowserOnApp();
      if (!aiBrowser) return;
      const now = Date.now();
      if (now - lastAiBrowserStrikeAt < 10_000) return;
      lastAiBrowserStrikeAt = now;
      safeSendToBackground(
        { type: 'ALGOMIND_PLATFORM_VIOLATION', reason: `AI browser blocked during challenge: ${aiBrowser}` },
        'ai-browser'
      );
    });
  } catch { }
}

setInterval(checkAiBrowserDuringChallenge, 5000);

log('AlgoMind bridge content script ready.');
