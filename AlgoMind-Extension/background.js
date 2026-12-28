/**
 * background.js — AlgoMind Fair Play Extension
 * Service Worker (Manifest V3)
 *
 * Key guarantees:
 *  - max_strikes is synced from the backend challenge start payload
 *  - Every strike triggers a Chrome notification (not just the last)
 *  - 1500ms debounce prevents cascading events (onFocusChanged + onActivated
 *    + onCreated firing together) from registering multiple strikes
 *  - windowBlurred flag: only 1 strike for leaving browser, 0 for returning
 *  - 2s grace period for new tabs so opening LC/CF doesn't count as violation
 *  - Extension-disabled mid-challenge: if heartbeat misses 3 loops (~15s), forfeit
 */

const DEBUG = false;
const log = (...a) => DEBUG && console.log('[AlgoMind BG]', ...a);

// ─── Constants ─────────────────────────────────────────────────────────────────
const HEARTBEAT_ALARM = 'algomind_heartbeat';
const HEARTBEAT_INTERVAL_MS = 4000;
const NEW_TAB_GRACE_MS = 2500;
const VIOLATION_DEBOUNCE_MS = 1500;   // Ignore a 2nd violation inside this window

// Whitelisted domains — switching to these is NEVER a violation
const WHITELISTED_DOMAINS = [
  'leetcode.com',
  'codeforces.com',
  'atcoder.jp',
];

// Paths restricted even on whitelisted platforms
const RESTRICTED_PATHS = {
  'leetcode.com': ['/solutions', '/discuss', '/explore', '/companies'],
  'codeforces.com': ['/blog', '/tutorial'],
};

// ─── State ─────────────────────────────────────────────────────────────────────
const TRACK_TTL_MS = 2 * 60 * 60 * 1000;   // 2 hours max per redirected solve
const MAX_PENDING_ACCEPTED = 20;

let state = {
  active: false,
  partyCode: null,
  strikes: 0,
  maxStrikes: 3,          // overridden from challenge start payload
  algomindTabId: null,
  challengeTabIds: new Set(),
  lastHeartbeat: null,
  windowBlurred: false,      // true = browser already flagged once for this blur
  pendingTabIds: new Set(),  // tabs in grace period
  lastViolationAt: 0,          // timestamp of last recorded violation (for debounce)
};

// Practice solve tracking (optional; ONLY for Dashboard & Plan, NEVER for Challenges/Assignments)
let autoSyncEnabled = true; // user-controlled optional toggle in popup
let trackedSolves = {};     // { [slug]: { slug, title, url, platform, source, ts } }
let pendingAccepted = [];   // [{ slug, title, url, platform, source, ts }]
let recentAccepted = {};    // { [slug]: ts } — survives pendingAccepted flush for 60s
const RECENT_ACCEPTED_DEDUPE_MS = 60_000;

function pruneTrackedSolves() {
  const now = Date.now();
  let changed = false;
  for (const [slug, entry] of Object.entries(trackedSolves)) {
    if (!entry || now - (entry.ts || 0) > TRACK_TTL_MS) {
      delete trackedSolves[slug];
      changed = true;
    }
  }
  for (const [slug, ts] of Object.entries(recentAccepted)) {
    if (!ts || now - ts > RECENT_ACCEPTED_DEDUPE_MS) {
      delete recentAccepted[slug];
      changed = true;
    }
  }
  return changed;
}

async function saveTrackingState() {
  pruneTrackedSolves();
  await chrome.storage.local.set({
    algomind_auto_sync_enabled: autoSyncEnabled,
    algomind_tracked_solves: trackedSolves,
    algomind_pending_accepted: pendingAccepted.slice(-MAX_PENDING_ACCEPTED),
    algomind_recent_accepted: recentAccepted,
  });
}

async function loadTrackingState() {
  const data = await chrome.storage.local.get([
    'algomind_auto_sync_enabled',
    'algomind_tracked_solves',
    'algomind_pending_accepted',
    'algomind_recent_accepted',
  ]);
  autoSyncEnabled = data.algomind_auto_sync_enabled !== false;
  trackedSolves = (data.algomind_tracked_solves && typeof data.algomind_tracked_solves === 'object')
    ? data.algomind_tracked_solves
    : {};
  pendingAccepted = Array.isArray(data.algomind_pending_accepted)
    ? data.algomind_pending_accepted
    : [];
  recentAccepted = (data.algomind_recent_accepted && typeof data.algomind_recent_accepted === 'object')
    ? data.algomind_recent_accepted
    : {};
  if (pruneTrackedSolves()) await saveTrackingState();
}

async function broadcastToAlgomindTabs(payload) {
  const tabs = await chrome.tabs.query({}).catch(() => []);
  const targets = tabs.filter(t => t.id && isAlgomindUrl(t.url || ''));
  for (const t of targets) {
    chrome.tabs.sendMessage(t.id, payload, () => {
      if (chrome.runtime.lastError) log('Broadcast fail:', chrome.runtime.lastError.message);
    });
  }
}

async function recordAcceptedSubmission(entry) {
  const slug = String(entry?.slug || '').trim().toLowerCase();
  if (!slug) return { recorded: false };

  await loadTrackingState();

  // Strictly practice-only: NEVER auto-sync while a Challenge/Assignment is active or disabled
  if (!autoSyncEnabled) return { recorded: false, disabled: true };
  if (state.active) return { recorded: false, blockedInChallenge: true };

  const tracked = trackedSolves[slug];
  const src = String(entry?.source || tracked?.source || 'dashboard').toLowerCase();
  if (src === 'challenge' || src === 'assignment' || src === 'exam') {
    return { recorded: false, blockedScope: true };
  }

  const now = Date.now();
  // Deduplicate even AFTER pendingAccepted was already consumed by a tab
  const lastAt = recentAccepted[slug] || 0;
  if (now - lastAt < RECENT_ACCEPTED_DEDUPE_MS) {
    return { recorded: false, duplicate: true };
  }

  const platform = String(entry.platform || tracked?.platform || 'leetcode').toLowerCase();
  const defaultUrl = platform === 'codeforces'
    ? `https://codeforces.com/problemset/problem/${slug.replace('-', '/')}`
    : `https://leetcode.com/problems/${slug}/`;

  const event = {
    type: 'ALGOMIND_SUBMISSION_ACCEPTED',
    platform,
    slug,
    title: entry.title || tracked?.title || slug,
    url: entry.url || tracked?.url || defaultUrl,
    source: src,
    ts: now,
  };

  recentAccepted[slug] = now;
  pendingAccepted.push(event);
  if (pendingAccepted.length > MAX_PENDING_ACCEPTED) {
    pendingAccepted = pendingAccepted.slice(-MAX_PENDING_ACCEPTED);
  }
  if (tracked) delete trackedSolves[slug];
  await saveTrackingState();

  // Relay to every open AlgoMind tab so Dashboard & PlanView update immediately
  await broadcastToAlgomindTabs(event);
  return { recorded: true, tracked: Boolean(tracked) };
}

// ─── Persistence ───────────────────────────────────────────────────────────────
async function saveState() {
  await chrome.storage.local.set({
    algomind_state: {
      active: state.active,
      partyCode: state.partyCode,
      strikes: state.strikes,
      maxStrikes: state.maxStrikes,
      algomindTabId: state.algomindTabId,
      challengeTabIds: [...state.challengeTabIds],
      lastHeartbeat: state.lastHeartbeat,
      windowBlurred: state.windowBlurred,
      lastViolationAt: state.lastViolationAt,
    },
  });
}

async function loadState() {
  const data = await chrome.storage.local.get('algomind_state');
  if (data.algomind_state) {
    const s = data.algomind_state;
    state = {
      ...s,
      challengeTabIds: new Set(s.challengeTabIds || []),
      pendingTabIds: new Set(),
    };
    log('State restored:', state);
  }
}

// ─── Challenge Lifecycle ───────────────────────────────────────────────────────
async function startChallenge(partyCode, maxStrikes, senderTabId) {
  state.active = true;
  state.partyCode = partyCode;
  state.strikes = 0;
  state.maxStrikes = maxStrikes || 3;
  state.algomindTabId = senderTabId;
  state.challengeTabIds = new Set();
  state.lastHeartbeat = Date.now();
  state.windowBlurred = false;
  state.pendingTabIds = new Set();
  state.lastViolationAt = 0;
  await saveState();
  scheduleHeartbeat();
  log('Challenge started:', partyCode, 'maxStrikes:', state.maxStrikes);
  notifyAlgomindTab({ type: 'ALGOMIND_EXTENSION_STATUS', active: true, strikes: 0 });
}

async function stopChallenge() {
  state.active = false;
  state.partyCode = null;
  state.strikes = 0;
  state.challengeTabIds = new Set();
  state.windowBlurred = false;
  state.pendingTabIds = new Set();
  state.lastViolationAt = 0;
  chrome.alarms.clear(HEARTBEAT_ALARM);
  if (heartbeatTimer) { clearTimeout(heartbeatTimer); heartbeatTimer = null; }
  await saveState();
  log('Challenge stopped.');
}

// ─── Heartbeat ─────────────────────────────────────────────────────────────────
function scheduleHeartbeat() {
  chrome.alarms.clear(HEARTBEAT_ALARM);
  chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 1 });
  runHeartbeatLoop();
}

let heartbeatTimer = null;
let heartbeatMissCount = 0;
const MAX_MISSED_BEATS = 3;   // 3 × 4s = 12s with no heartbeat → extension was killed

function runHeartbeatLoop() {
  if (heartbeatTimer) clearTimeout(heartbeatTimer);
  if (!state.active) return;

  state.lastHeartbeat = Date.now();
  heartbeatMissCount = 0;   // reset: we are running, not dead
  saveState();
  notifyAlgomindTab({ type: 'ALGOMIND_HEARTBEAT', timestamp: state.lastHeartbeat });
  log('Heartbeat:', state.lastHeartbeat);

  heartbeatTimer = setTimeout(runHeartbeatLoop, HEARTBEAT_INTERVAL_MS);
}

// The extension being killed/disabled means the service worker dies — it can't
// detect its own death. Instead the FRONTEND useExtensionPulse hook detects
// missed pulse responses and calls /party/<code>/strike/ directly.
// However, if the alarm fires but the service worker wakes up and the challenge
// is still marked active but heartbeats have been missed, we know time has passed.
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === HEARTBEAT_ALARM && state.active) {
    runHeartbeatLoop();
  }
});

// ─── Violation / Strike System ─────────────────────────────────────────────────
async function recordViolation(reason) {
  if (!state.active) return;
  if (state.strikes >= state.maxStrikes) return;

  // Debounce — ignore rapid duplicate events (e.g., focus+activated+created)
  const now = Date.now();
  if (now - state.lastViolationAt < VIOLATION_DEBOUNCE_MS) {
    log('Violation debounced:', reason);
    return;
  }
  state.lastViolationAt = now;
  state.strikes++;
  log(`Violation #${state.strikes}/${state.maxStrikes}: ${reason}`);
  await saveState();

  // Notify React app so it can call /party/<code>/strike/ and refresh UI
  notifyAlgomindTab({ type: 'ALGOMIND_VIOLATION', strikes: state.strikes, maxStrikes: state.maxStrikes, reason });
  // Also show strike banner on open challenge platform tabs
  for (const tabId of state.challengeTabIds) {
    chrome.tabs.sendMessage(tabId, { type: 'ALGOMIND_VIOLATION', strikes: state.strikes, maxStrikes: state.maxStrikes, reason }, () => {
      if (chrome.runtime.lastError) log('Challenge tab msg fail:', chrome.runtime.lastError.message);
    });
  }

  // Auto-forfeit when max reached
  if (state.strikes >= state.maxStrikes) {
    setTimeout(() => triggerForfeit(`${state.maxStrikes} violations — fair play forfeited`), 600);
    return;
  }

  // Chrome notification for EVERY strike
  const remaining = state.maxStrikes - state.strikes;
  chrome.notifications.create(`strike_${now}`, {
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: `⚠️ AlgoMind Strike ${state.strikes}/${state.maxStrikes}`,
    message: remaining === 1
      ? `Final warning! ${reason}. Next violation = auto-forfeit.`
      : `${reason}. ${remaining} violation${remaining > 1 ? 's' : ''} left before forfeit.`,
    priority: 2,
  });

  // Schedule next continuous strike if still violating
  clearContinuousViolation();
  if (state.strikes < state.maxStrikes) {
    continuousViolationTimer = setTimeout(checkAndApplyContinuousViolation, 7000);
  }
}

async function triggerForfeit(reason) {
  if (!state.active) return;
  log('Auto-forfeit:', reason);
  notifyAlgomindTab({ type: 'ALGOMIND_TRIGGER_FORFEIT', reason });
  chrome.notifications.create(`forfeit_${Date.now()}`, {
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: '❌ AlgoMind — Auto Forfeited',
    message: `Auto-forfeited. Reason: ${reason}`,
    priority: 2,
  });
  await stopChallenge();
}

// ─── URL Helpers ───────────────────────────────────────────────────────────────
function isWhitelistedUrl(url) {
  if (!url) return false;
  return WHITELISTED_DOMAINS.some(d => url.includes(d));
}

function isRestrictedUrl(url) {
  if (!url) return false;
  for (const [domain, paths] of Object.entries(RESTRICTED_PATHS)) {
    if (url.includes(domain)) {
      if (paths.some(p => url.includes(p))) return true;
    }
  }
  return false;
}

function isAlgomindUrl(url) {
  if (!url) return false;
  // localhost/127.0.0.1 dev or deployed Render/algomind URL
  return url.includes('localhost') || url.includes('127.0.0.1') || url.includes('algomind') || url.includes('onrender.com');
}

// ─── Continuous Violation Checking ─────────────────────────────────────────────
let continuousViolationTimer = null;

function clearContinuousViolation() {
  if (continuousViolationTimer) {
    clearTimeout(continuousViolationTimer);
    continuousViolationTimer = null;
    log('Continuous violation timer cleared.');
  }
}

async function checkAndApplyContinuousViolation() {
  if (!state.active) return;
  if (state.strikes >= state.maxStrikes) return;

  if (state.windowBlurred) {
    recordViolation('Continuously away from browser (>7s)');
    return;
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  if (!activeTab) return;

  const url = activeTab.url || '';
  if (activeTab.id === state.algomindTabId || isAlgomindUrl(url)) {
    clearContinuousViolation();
    return;
  }

  if (isWhitelistedUrl(url)) {
    if (isRestrictedUrl(url)) {
      recordViolation('Continuously on restricted page (>7s)');
    } else {
      clearContinuousViolation();
    }
    return;
  }

  if (url && !url.startsWith('chrome://') && url !== 'about:blank') {
    recordViolation('Continuously on unrelated tab (>7s)');
  } else {
    clearContinuousViolation();
  }
}

// ─── Send to AlgoMind Tab ──────────────────────────────────────────────────────
function notifyAlgomindTab(payload) {
  if (!state.algomindTabId) return;
  chrome.tabs.sendMessage(state.algomindTabId, payload, () => {
    if (chrome.runtime.lastError) log('Tab msg fail:', chrome.runtime.lastError.message);
  });
}

// ─── Tab Listeners ─────────────────────────────────────────────────────────────

// onActivated fires when user switches to a tab
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  if (!state.active) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return;

  const url = tab.url || '';
  log('Tab activated:', tabId, url);

  // AlgoMind tab itself — always fine
  if (tabId === state.algomindTabId) { clearContinuousViolation(); return; }
  if (isAlgomindUrl(url)) { clearContinuousViolation(); return; }

  // Whitelisted coding platforms — never a violation unless restricted path
  if (isWhitelistedUrl(url)) {
    if (isRestrictedUrl(url)) recordViolation(`Restricted page opened: ${new URL(url).pathname}`);
    else clearContinuousViolation();
    return;
  }

  // Tab is in grace period (just created — may navigate to LC/CF soon)
  if (state.pendingTabIds.has(tabId)) return;

  // Empty/new-tab/chrome:// pages — ignore
  if (!url || url.startsWith('chrome://') || url === 'about:blank') return;

  recordViolation('Switched to unrelated tab');
});

// onCreated: new tab opened
chrome.tabs.onCreated.addListener((tab) => {
  if (!state.active) return;

  // Add to grace period
  state.pendingTabIds.add(tab.id);
  log('New tab grace:', tab.id);

  setTimeout(async () => {
    if (!state.pendingTabIds.has(tab.id)) return;
    state.pendingTabIds.delete(tab.id);

    const fresh = await chrome.tabs.get(tab.id).catch(() => null);
    if (!fresh) return;

    const url = fresh.url || '';
    if (isAlgomindUrl(url)) return;
    if (isWhitelistedUrl(url)) return;
    if (!url || url.startsWith('chrome://') || url === 'about:blank') return;

    recordViolation('Opened unrelated tab during challenge');
  }, NEW_TAB_GRACE_MS);
});

// onUpdated: track when a pending tab resolves its URL
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!state.active) return;
  if (changeInfo.status !== 'complete') return;

  const url = tab.url || '';

  // If the pending tab navigated to a platform, clear it from grace
  if (state.pendingTabIds.has(tabId) && isWhitelistedUrl(url)) {
    state.pendingTabIds.delete(tabId);
    state.challengeTabIds.add(tabId);
    saveState();
    log('Pending tab resolved to platform:', tabId, url);
    return;
  }

  // Track coding platform tabs
  if (isWhitelistedUrl(url)) {
    state.challengeTabIds.add(tabId);
    saveState();
    if (!isRestrictedUrl(url)) clearContinuousViolation();
  }

  // Navigated to restricted path on a platform
  if (isRestrictedUrl(url)) {
    recordViolation(`Restricted page: ${url}`);
  }
});

// ─── Window Focus ───────────────────────────────────────────────────────────────
// FIX: windowBlurred flag guarantees exactly 1 strike for losing focus,
// and 0 additional strikes for regaining it.
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (!state.active) return;

  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    if (!state.windowBlurred) {
      state.windowBlurred = true;
      saveState();
      recordViolation('Left the browser window');
    }
  } else {
    // Focus regained — clear flag
    if (state.windowBlurred) {
      state.windowBlurred = false;
      saveState();
      log('Window focus regained — checking foreground state.');
      checkAndApplyContinuousViolation(); // this will cleanly clear it if valid, or trigger if invalid
    }
  }
});

// ─── Message Listener ──────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  log('Message:', msg.type);

  switch (msg.type) {
    case 'ALGOMIND_CHALLENGE_START':
      startChallenge(
        msg.partyCode,
        msg.maxStrikes || 3,
        sender.tab?.id,
      );
      sendResponse({ status: 'ok' });
      break;

    case 'ALGOMIND_CHALLENGE_END':
      stopChallenge();
      sendResponse({ status: 'ok' });
      break;

    case 'ALGOMIND_PING':
      sendResponse({ type: 'ALGOMIND_PONG', installed: true });
      break;

    case 'ALGOMIND_STATE_REQUEST':
      sendResponse({ state: { active: state.active, strikes: state.strikes, maxStrikes: state.maxStrikes } });
      break;

    case 'ALGOMIND_PULSE_ACK':
      sendResponse({ alive: state.active });
      break;

    case 'ALGOMIND_PLATFORM_VIOLATION':
      recordViolation(msg.reason || 'Visited restricted page');
      sendResponse({ status: 'ok' });
      break;

    case 'ALGOMIND_TRACK_SOLVE': {
      const slug = String(msg.slug || '').trim().toLowerCase();
      const src = String(msg.source || 'dashboard').toLowerCase();
      if (src === 'challenge' || src === 'assignment' || src === 'exam') {
        sendResponse({ status: 'blocked_scope' });
        break;
      }
      if (slug) {
        loadTrackingState().then(async () => {
          if (!autoSyncEnabled || state.active) {
            sendResponse({ status: 'skipped', autoSyncEnabled, challengeActive: Boolean(state.active) });
            return;
          }
          trackedSolves[slug] = {
            slug,
            title: msg.title || slug,
            url: msg.url || (msg.platform === 'codeforces'
              ? `https://codeforces.com/problemset/problem/${slug.replace('-', '/')}`
              : `https://leetcode.com/problems/${slug}/`),
            platform: msg.platform || 'leetcode',
            source: src,
            ts: Date.now(),
          };
          await saveTrackingState();
          sendResponse({ status: 'ok', slug });
        });
        return true;
      }
      sendResponse({ status: 'ignored' });
      break;
    }

    case 'ALGOMIND_SET_AUTO_SYNC':
      loadTrackingState().then(async () => {
        autoSyncEnabled = Boolean(msg.enabled);
        await saveTrackingState();
        sendResponse({ status: 'ok', autoSyncEnabled });
      });
      return true;

    case 'ALGOMIND_SHOULD_TRACK_SLUG': {
      const slug = String(msg.slug || '').trim().toLowerCase();
      loadTrackingState().then(() => {
        const tracked = Boolean(slug && trackedSolves[slug]);
        const allowPracticeSync = Boolean(autoSyncEnabled && !state.active);
        sendResponse({ tracked, challengeActive: Boolean(state.active), autoSyncEnabled, trackOnSubmit: allowPracticeSync });
      });
      return true;
    }

    case 'ALGOMIND_SUBMISSION_ACCEPTED':
      recordAcceptedSubmission(msg).then((result) => sendResponse(result));
      return true;

    case 'ALGOMIND_CONSUME_PENDING_ACCEPTED':
      loadTrackingState().then(async () => {
        const items = [...pendingAccepted];
        pendingAccepted = [];
        await saveTrackingState();
        sendResponse({ items });
      });
      return true;

    default:
      break;
  }
  return true;
});

// ─── Startup ───────────────────────────────────────────────────────────────────
(async () => {
  await loadState();
  await loadTrackingState();
  if (state.active) {
    log('Resuming active challenge after service worker restart.');
    runHeartbeatLoop();
  }
})();
