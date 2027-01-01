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
const HEARTBEAT_INTERVAL_MS = 2000;
const NEW_TAB_GRACE_MS = 2500;
const VIOLATION_DEBOUNCE_MS = 1500;   // Ignore a 2nd violation inside this window

// Whitelisted domains — switching to these is NEVER a violation
const WHITELISTED_DOMAINS = [
  'leetcode.com',
  'codeforces.com',
  'atcoder.jp',
];

// Restricted path segments (case-insensitive, URL-decoded)
const RESTRICTED_PATH_REGEX = {
  'leetcode.com': /(^|\/)(solutions|discuss|explore|companies|editorial)(\/|$)/i,
  'codeforces.com': /(^|\/)(blog|tutorial|gym|comment|standings|hacks|editorial)(\/|$)/i,
  'atcoder.jp': /(^|\/)(editorial|standings)(\/|$)/i,
};

// AI assistant & coding agent domains blocked and flagged ONLY during active challenges
const AI_BLOCKED_DOMAINS = [
  'gemini.google.com',
  'aistudio.google.com',
  'bard.google.com',
  'notebooklm.google.com',
  'idx.google.com',
  'jules.google.com',
  'chatgpt.com',
  'chat.openai.com',
  'operator.chatgpt.com',
  'openai.com',
  'sora.com',
  'claude.ai',
  'anthropic.com',
  'perplexity.ai',
  'labs.perplexity.ai',
  'copilot.microsoft.com',
  'copilot.github.com',
  'deepseek.com',
  'grok.com',
  'x.ai',
  'poe.com',
  'phind.com',
  'you.com',
  'meta.ai',
  'mistral.ai',
  'cohere.com',
  'groq.com',
  'qwen.ai',
  'moonshot.cn',
  'manus.im',
  'genspark.ai',
  'character.ai',
  'blackbox.ai',
  'cursor.com',
  'v0.dev',
  'bolt.new',
  'lovable.dev',
  'devin.ai',
  'windsurf.com',
  'codeium.com',
  'tabnine.com',
  'replit.com',
  'sourcegraph.com',
];

const AI_BLOCKED_PATH_RULES = [
  { domain: 'bing.com', regex: /^\/(chat|copilot)(\/|$)/i, label: 'Microsoft Copilot (Bing)' },
  { domain: 'github.com', regex: /^\/(features\/copilot|copilot)(\/|$)/i, label: 'GitHub Copilot' },
  { domain: 'huggingface.co', regex: /^\/chat(\/|$)/i, label: 'HuggingChat' },
];

const AI_BROWSER_INTERNAL_PREFIXES = [
  'chrome://glic',
  'chrome://read-anything',
  'chrome://gemini',
  'edge://sidebar',
  'edge://copilot',
  'comet://',
];

function detectBlockedAiTarget(url) {
  if (!url || typeof url !== 'string') return null;
  const lower = url.toLowerCase();
  if (lower.startsWith(chrome.runtime.getURL('blocked.html').toLowerCase())) return null;
  for (const prefix of AI_BROWSER_INTERNAL_PREFIXES) {
    if (lower.startsWith(prefix)) return prefix.replace(/[:/]+$/, '');
  }
  const u = parseUrlSafe(url);
  if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return null;
  const host = u.hostname.toLowerCase();
  for (const d of AI_BLOCKED_DOMAINS) {
    if (hostMatchesDomain(host, d)) return d;
  }
  const path = (u.pathname || '').toLowerCase();
  for (const rule of AI_BLOCKED_PATH_RULES) {
    if (hostMatchesDomain(host, rule.domain) && rule.regex.test(path)) return rule.label;
  }
  return null;
}

function isBlockedPageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith(chrome.runtime.getURL('blocked.html'));
}

async function blockTabAndStrike(tabId, targetLabel, reason) {
  if (!state.active) return;
  await recordViolation(reason);
  if (!tabId) return;
  const blockedUrl = chrome.runtime.getURL(
    `blocked.html?site=${encodeURIComponent(targetLabel)}&reason=${encodeURIComponent(reason)}&strikes=${encodeURIComponent(String(state.strikes))}&max=${encodeURIComponent(String(state.maxStrikes))}`,
  );
  try {
    await chrome.tabs.update(tabId, { url: blockedUrl });
  } catch (e) {
    log('Failed to redirect blocked tab:', e?.message || e);
  }
}

// Allowed exact hostnames for AlgoMind web app (prevents *.onrender.com or query-string spoofing)
const ALGOMIND_HOST_EXACT = new Set([
  'localhost',
  '127.0.0.1',
  'algomind-frontend-dvfp.onrender.com',
  'algomind-backend-vl2n.onrender.com',
  'algomind-docker.onrender.com',
]);

// Active-challenge direct backend pulse credentials (in-memory only, wiped on stopChallenge)
let pulseAuth = {
  apiBase: '',
  token: '',
  nonce: '',
  lastPulseAt: 0,
};

function isAllowedApiBase(rawBase) {
  const u = parseUrlSafe(rawBase);
  if (!u) return false;
  if (!['http:', 'https:'].includes(u.protocol)) return false;
  return ALGOMIND_HOST_EXACT.has((u.hostname || '').toLowerCase());
}

async function sendDirectBackendPulse() {
  if (!state.active || !state.partyCode || !pulseAuth.apiBase || !pulseAuth.token) return;
  const now = Date.now();
  if (now - pulseAuth.lastPulseAt < 4500) return; // pulse every ~5s
  pulseAuth.lastPulseAt = now;

  try {
    const cleanBase = pulseAuth.apiBase.replace(/\/+$/, '');
    const apiRoot = cleanBase.endsWith('/api') ? cleanBase : `${cleanBase}/api`;
    const res = await fetch(`${apiRoot}/challenges/party/${encodeURIComponent(state.partyCode)}/pulse/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${pulseAuth.token}`,
      },
      body: JSON.stringify({
        nonce: pulseAuth.nonce || '',
        extension_id: chrome.runtime.id,
        source: 'extension_sw',
      }),
    });
    if (!res.ok) {
      log('Direct pulse HTTP error:', res.status);
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (data && data.nonce) pulseAuth.nonce = String(data.nonce);
    if (data && data.alive === false) {
      log('Server reports challenge inactive — stopping extension monitoring.');
      await stopChallenge(state.partyCode, { force: true });
    }
  } catch (e) {
    log('Direct pulse failed:', e?.message || e);
  }
}

function parseUrlSafe(url) {
  if (!url || typeof url !== 'string') return null;
  try { return new URL(url); } catch { return null; }
}

function hostMatchesDomain(hostname, domain) {
  const h = (hostname || '').toLowerCase();
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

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
let challengeTelemetry = {}; // { [slug]: { openedAt, wasAlreadySolved, typingCount, pasteCount, lastActivityAt } }

// Practice solve tracking (optional; ONLY for Dashboard & Plan, NEVER for Challenges/Assignments)
let autoSyncEnabled = true; // user-controlled optional toggle in popup
let trackedSolves = {};     // { [slug]: { slug, title, url, platform, source, ts } }
let pendingAccepted = [];   // [{ slug, title, url, platform, source, ts }]
let recentAccepted = {};    // { [slug]: ts } — survives pendingAccepted flush for 60s
let pendingSilentSlugs = []; // silent passive solved slugs queued for DB/Redis sync
let seenSilentSlugs = {};    // { [slug]: ts } — dedupe for 24h so we don't re-send
const RECENT_ACCEPTED_DEDUPE_MS = 60_000;
const SILENT_SOLVED_DEDUPE_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING_SILENT = 200;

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
  for (const [slug, ts] of Object.entries(seenSilentSlugs)) {
    if (!ts || now - ts > SILENT_SOLVED_DEDUPE_MS) {
      delete seenSilentSlugs[slug];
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
    algomind_pending_silent_slugs: pendingSilentSlugs.slice(-MAX_PENDING_SILENT),
    algomind_seen_silent_slugs: seenSilentSlugs,
  });
}

async function loadTrackingState() {
  const data = await chrome.storage.local.get([
    'algomind_auto_sync_enabled',
    'algomind_tracked_solves',
    'algomind_pending_accepted',
    'algomind_recent_accepted',
    'algomind_pending_silent_slugs',
    'algomind_seen_silent_slugs',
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
  pendingSilentSlugs = Array.isArray(data.algomind_pending_silent_slugs)
    ? data.algomind_pending_silent_slugs
    : [];
  seenSilentSlugs = (data.algomind_seen_silent_slugs && typeof data.algomind_seen_silent_slugs === 'object')
    ? data.algomind_seen_silent_slugs
    : {};
  if (pruneTrackedSolves()) await saveTrackingState();
}

async function recordSilentSolvedSlug(entry) {
  const slug = String(entry?.slug || '').trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]{1,140}$/.test(slug)) return { recorded: false };
  await loadTrackingState();
  if (!autoSyncEnabled || state.active) return { recorded: false };

  const now = Date.now();
  if (seenSilentSlugs[slug] && now - seenSilentSlugs[slug] < SILENT_SOLVED_DEDUPE_MS) {
    return { recorded: false, duplicate: true };
  }
  seenSilentSlugs[slug] = now;
  if (!pendingSilentSlugs.includes(slug)) {
    pendingSilentSlugs.push(slug);
    if (pendingSilentSlugs.length > MAX_PENDING_SILENT) {
      pendingSilentSlugs = pendingSilentSlugs.slice(-MAX_PENDING_SILENT);
    }
  }
  await saveTrackingState();
  await broadcastToAlgomindTabs({ type: 'ALGOMIND_SILENT_SOLVED_SYNC', slugs: [slug] });
  return { recorded: true, silent: true };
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
async function startChallenge(partyCode, maxStrikes, senderTabId, senderUrl) {
  if (senderUrl && !isAlgomindUrl(senderUrl)) return;
  const code = String(partyCode || '').trim();
  if (!code) return;
  // Prevent overwriting a different active challenge from DevTools
  if (state.active && state.partyCode && state.partyCode !== code) return;

  const clampedMax = Math.max(1, Math.min(50, Number(maxStrikes) || 10));
  state.active = true;
  state.partyCode = code;
  state.strikes = 0;
  state.maxStrikes = clampedMax;
  state.algomindTabId = senderTabId;
  state.challengeTabIds = new Set();
  state.lastHeartbeat = Date.now();
  state.windowBlurred = false;
  state.pendingTabIds = new Set();
  state.lastViolationAt = 0;
  await saveState();
  scheduleHeartbeat();
  log('Challenge started:', code, 'maxStrikes:', clampedMax);
  notifyAlgomindTab({ type: 'ALGOMIND_EXTENSION_STATUS', active: true, strikes: 0, maxStrikes: clampedMax });
}

async function stopChallenge(partyCode, { force = false } = {}) {
  // Require matching partyCode unless triggered internally (e.g., auto-forfeit)
  if (!force && state.active && state.partyCode && partyCode && String(partyCode).trim() !== state.partyCode) {
    return false;
  }
  state.active = false;
  state.partyCode = null;
  state.strikes = 0;
  state.challengeTabIds = new Set();
  state.windowBlurred = false;
  state.pendingTabIds = new Set();
  state.lastViolationAt = 0;
  pulseAuth = { apiBase: '', token: '', nonce: '', lastPulseAt: 0 };
  challengeTelemetry = {};
  await chrome.storage.local.remove('algomind_challenge_telemetry').catch(() => {});
  chrome.alarms.clear(HEARTBEAT_ALARM);
  if (heartbeatTimer) { clearTimeout(heartbeatTimer); heartbeatTimer = null; }
  await saveState();
  log('Challenge stopped.');
  return true;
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
  sendDirectBackendPulse();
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
    iconUrl: chrome.runtime.getURL('icons/icon48.png'),
    title: `AlgoMind Strike ${state.strikes}/${state.maxStrikes}`,
    message: remaining === 1
      ? `Final warning: ${reason}. Next violation forfeits the match.`
      : `${reason}. ${remaining} strike${remaining > 1 ? 's' : ''} remaining.`,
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
    iconUrl: chrome.runtime.getURL('icons/icon48.png'),
    title: 'AlgoMind Challenge Forfeited',
    message: `Match forfeited. Reason: ${reason}`,
    priority: 2,
  });
  await stopChallenge(null, { force: true });
}

// ─── URL Helpers (strict hostname + decoded path matching) ────────────────────
function isWhitelistedUrl(url) {
  const u = parseUrlSafe(url);
  if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return false;
  return WHITELISTED_DOMAINS.some((d) => hostMatchesDomain(u.hostname, d));
}

function isRestrictedUrl(url) {
  const u = parseUrlSafe(url);
  if (!u) return false;
  let decodedPath = u.pathname || '';
  try { decodedPath = decodeURIComponent(decodedPath); } catch { }
  const normalizedPath = decodedPath.toLowerCase();
  for (const [domain, regex] of Object.entries(RESTRICTED_PATH_REGEX)) {
    if (hostMatchesDomain(u.hostname, domain) && regex.test(normalizedPath)) {
      return true;
    }
  }
  return false;
}

function isAlgomindUrl(url) {
  const u = parseUrlSafe(url);
  if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return false;
  const host = u.hostname.toLowerCase();
  if (ALGOMIND_HOST_EXACT.has(host)) return true;
  if (host.startsWith('algomind') && host.endsWith('.onrender.com')) return true;
  return false;
}

function isBenignBrowserUrl(url) {
  if (!url) return true;
  return (
    url === 'about:blank' ||
    url === 'about:newtab' ||
    url === 'about:home' ||
    url.startsWith('chrome://newtab') ||
    url.startsWith('edge://newtab') ||
    isBlockedPageUrl(url)
  );
}

function evaluateActiveTabUrl(url, tabId = null) {
  if (isBlockedPageUrl(url)) {
    clearContinuousViolation();
    return;
  }
  const aiTarget = detectBlockedAiTarget(url);
  if (aiTarget) {
    blockTabAndStrike(tabId, aiTarget, `AI assistant blocked during challenge: ${aiTarget}`);
    return;
  }
  if (isAlgomindUrl(url)) {
    clearContinuousViolation();
    return;
  }
  if (isWhitelistedUrl(url)) {
    if (isRestrictedUrl(url)) {
      const u = parseUrlSafe(url);
      recordViolation(`Restricted page opened: ${u ? u.pathname : url}`);
    } else {
      clearContinuousViolation();
    }
    return;
  }
  if (!isBenignBrowserUrl(url)) {
    recordViolation('Navigated to unrelated page during challenge');
  }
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

  if (!isBenignBrowserUrl(url)) {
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

  // Incognito tab switch — always flagged immediately during a challenge
  if (tab.incognito) {
    recordViolation('Switched to incognito tab during challenge');
    return;
  }

  // AlgoMind tab itself — always fine
  if (tabId === state.algomindTabId) { clearContinuousViolation(); return; }
  if (isBlockedPageUrl(url)) { clearContinuousViolation(); return; }

  // Block AI assistants & AI browser internal pages immediately
  const aiTarget = detectBlockedAiTarget(url);
  if (aiTarget) {
    blockTabAndStrike(tabId, aiTarget, `AI assistant blocked during challenge: ${aiTarget}`);
    return;
  }

  if (isAlgomindUrl(url)) { clearContinuousViolation(); return; }

  // Whitelisted coding platforms — never a violation unless restricted path
  if (isWhitelistedUrl(url)) {
    if (isRestrictedUrl(url)) recordViolation(`Restricted page opened: ${new URL(url).pathname}`);
    else clearContinuousViolation();
    return;
  }

  // Tab is in grace period (just created — may navigate to LC/CF soon)
  if (state.pendingTabIds.has(tabId)) return;

  // Empty/new-tab pages only — ignore; other chrome:// pages (extensions/history) trigger a strike
  if (isBenignBrowserUrl(url)) return;

  recordViolation('Switched to unrelated tab');
});

// onCreated: new tab opened
chrome.tabs.onCreated.addListener((tab) => {
  if (!state.active) return;

  if (tab.incognito) {
    recordViolation('Opened incognito tab during challenge');
    return;
  }

  // Add to grace period
  state.pendingTabIds.add(tab.id);
  log('New tab grace:', tab.id);

  setTimeout(async () => {
    if (!state.pendingTabIds.has(tab.id)) return;
    state.pendingTabIds.delete(tab.id);

    const fresh = await chrome.tabs.get(tab.id).catch(() => null);
    if (!fresh) return;

    const url = fresh.url || '';
    const aiTarget = detectBlockedAiTarget(url);
    if (aiTarget) {
      blockTabAndStrike(tab.id, aiTarget, `AI assistant blocked during challenge: ${aiTarget}`);
      return;
    }
    if (isAlgomindUrl(url)) return;
    if (isWhitelistedUrl(url)) return;
    if (isBenignBrowserUrl(url)) return;

    recordViolation('Opened unrelated tab during challenge');
  }, NEW_TAB_GRACE_MS);
});

// onUpdated: catch BOTH restricted paths AND same-tab navigation to unrelated sites
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!state.active) return;
  if (!changeInfo.url && changeInfo.status !== 'complete') return;

  const url = changeInfo.url || tab.url || '';
  if (isBlockedPageUrl(url)) return;

  // Immediately block & strike AI assistant domains in ANY tab during active challenge
  const aiTarget = detectBlockedAiTarget(url);
  if (aiTarget) {
    state.pendingTabIds.delete(tabId);
    blockTabAndStrike(tabId, aiTarget, `AI assistant blocked during challenge: ${aiTarget}`);
    return;
  }

  // Pending tab resolved to a coding platform
  if (state.pendingTabIds.has(tabId) && isWhitelistedUrl(url)) {
    state.pendingTabIds.delete(tabId);
    state.challengeTabIds.add(tabId);
    saveState();
    log('Pending tab resolved to platform:', tabId, url);
    if (isRestrictedUrl(url)) recordViolation(`Restricted page: ${url}`);
    return;
  }

  if (isWhitelistedUrl(url)) {
    state.challengeTabIds.add(tabId);
    saveState();
    if (isRestrictedUrl(url)) {
      recordViolation(`Restricted page: ${url}`);
    } else if (tab.active) {
      clearContinuousViolation();
    }
    return;
  }

  // Catch typing an unrelated URL (e.g. chatgpt.com) directly in the active tab
  if (tab.active && tabId !== state.algomindTabId && !isAlgomindUrl(url) && !isBenignBrowserUrl(url)) {
    recordViolation('Navigated active tab to unrelated site');
  }
});

// Catch opening a brand-new incognito window immediately
chrome.windows.onCreated.addListener((win) => {
  if (!state.active) return;
  if (win && win.incognito) {
    recordViolation('Opened incognito window during challenge');
  }
});

// ─── Window Focus ───────────────────────────────────────────────────────────────
// Guarantees 1 strike on blur, 0 on returning to a valid tab, AND catches switching
// directly to an incognito window or a second Chrome window with a cheating tab open.
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (!state.active) return;

  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    if (!state.windowBlurred) {
      state.windowBlurred = true;
      saveState();
      recordViolation('Left the browser window');
    }
    return;
  }

  state.windowBlurred = false;
  saveState();
  const win = await chrome.windows.get(windowId).catch(() => null);
  if (win && win.incognito) {
    recordViolation('Switched to incognito window during challenge');
    return;
  }
  const [activeTab] = await chrome.tabs.query({ active: true, windowId }).catch(() => []);
  if (activeTab && activeTab.incognito) {
    recordViolation('Switched to incognito window during challenge');
    return;
  }
  if (activeTab && activeTab.id !== state.algomindTabId) {
    evaluateActiveTabUrl(activeTab.url || '', activeTab.id);
  } else {
    clearContinuousViolation();
  }
});

// ─── Message Listener ──────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  log('Message:', msg.type);

  switch (msg.type) {
    case 'ALGOMIND_CHALLENGE_START':
      if (msg.apiBase && isAllowedApiBase(msg.apiBase) && msg.token) {
        pulseAuth = { apiBase: String(msg.apiBase), token: String(msg.token), nonce: '', lastPulseAt: 0 };
      }
      startChallenge(
        msg.partyCode,
        msg.maxStrikes || 10,
        sender.tab?.id,
        sender.tab?.url || '',
      );
      sendResponse({ status: 'ok', id: chrome.runtime.id });
      break;

    case 'ALGOMIND_SET_PULSE_AUTH':
      if (msg.apiBase && isAllowedApiBase(msg.apiBase) && msg.token) {
        pulseAuth.apiBase = String(msg.apiBase);
        pulseAuth.token = String(msg.token);
      }
      sendResponse({ status: 'ok' });
      break;

    case 'ALGOMIND_CHALLENGE_END':
      stopChallenge(msg.partyCode || null).then((ok) => sendResponse({ status: ok ? 'ok' : 'ignored' }));
      return true;

    case 'ALGOMIND_PING':
      sendResponse({ type: 'ALGOMIND_PONG', installed: true, id: chrome.runtime.id, version: '1.2.0', verified: true });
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

    case 'ALGOMIND_SOLVED_SEEN':
      recordSilentSolvedSlug(msg).then((result) => sendResponse(result));
      return true;

    case 'ALGOMIND_CONSUME_SILENT_SOLVED':
      loadTrackingState().then(async () => {
        const slugs = [...pendingSilentSlugs];
        pendingSilentSlugs = [];
        await saveTrackingState();
        sendResponse({ slugs });
      });
      return true;

    case 'ALGOMIND_CHALLENGE_TELEMETRY': {
      if (!state.active) {
        sendResponse({ status: 'inactive' });
        break;
      }
      const slug = String(msg.slug || '').trim().toLowerCase();
      const t = msg.telemetry || {};
      if (slug) {
        const prev = challengeTelemetry[slug];
        challengeTelemetry[slug] = {
          openedAt: prev?.openedAt || Number(t.openedAt) || Date.now(),
          wasAlreadySolved: prev ? Boolean(prev.wasAlreadySolved) : Boolean(t.wasAlreadySolved),
          typingCount: Math.max(prev?.typingCount || 0, Number(t.typingCount) || 0),
          pasteCount: Math.max(prev?.pasteCount || 0, Number(t.pasteCount) || 0),
          lastActivityAt: Math.max(prev?.lastActivityAt || 0, Number(t.lastActivityAt) || Date.now()),
        };
        chrome.storage.local.set({ algomind_challenge_telemetry: challengeTelemetry }).catch(() => {});
      }
      sendResponse({ status: 'ok' });
      break;
    }

    case 'ALGOMIND_GET_CHALLENGE_TELEMETRY': {
      const slug = String(msg.slug || '').trim().toLowerCase();
      chrome.storage.local.get('algomind_challenge_telemetry').then((data) => {
        const stored = data?.algomind_challenge_telemetry || {};
        const entry = challengeTelemetry[slug] || stored[slug] || null;
        sendResponse({ slug, telemetry: entry });
      }).catch(() => sendResponse({ slug, telemetry: challengeTelemetry[slug] || null }));
      return true;
    }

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

// ─── External Message Listener (externally_connectable — anti-spoof channel) ──
if (chrome.runtime?.onMessageExternal) chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  if (!sender?.url || !isAlgomindUrl(sender.url)) {
    sendResponse({ ok: false, error: 'unauthorized_origin' });
    return false;
  }
  const type = msg?.type || '';
  switch (type) {
    case 'ALGOMIND_PING':
      sendResponse({
        type: 'ALGOMIND_PONG',
        installed: true,
        verified: true,
        id: chrome.runtime.id,
        version: '1.2.0',
      });
      return false;

    case 'ALGOMIND_CHALLENGE_START':
      if (msg.apiBase && isAllowedApiBase(msg.apiBase) && msg.token) {
        pulseAuth = { apiBase: String(msg.apiBase), token: String(msg.token), nonce: '', lastPulseAt: 0 };
      }
      startChallenge(msg.partyCode, msg.maxStrikes || 10, sender.tab?.id, sender.url);
      sendResponse({ ok: true, id: chrome.runtime.id });
      return false;

    case 'ALGOMIND_SET_PULSE_AUTH':
      if (msg.apiBase && isAllowedApiBase(msg.apiBase) && msg.token) {
        pulseAuth.apiBase = String(msg.apiBase);
        pulseAuth.token = String(msg.token);
      }
      sendResponse({ ok: true });
      return false;

    case 'ALGOMIND_CHALLENGE_END':
      stopChallenge(msg.partyCode || null).then((ok) => sendResponse({ ok }));
      return true;

    case 'ALGOMIND_STATE_REQUEST':
      sendResponse({
        ok: true,
        id: chrome.runtime.id,
        state: {
          active: state.active,
          partyCode: state.partyCode,
          strikes: state.strikes,
          maxStrikes: state.maxStrikes,
          lastHeartbeat: state.lastHeartbeat,
        },
      });
      return false;

    case 'ALGOMIND_GET_CHALLENGE_TELEMETRY': {
      const slug = String(msg.slug || '').trim().toLowerCase();
      chrome.storage.local.get('algomind_challenge_telemetry').then((data) => {
        const stored = data?.algomind_challenge_telemetry || {};
        const entry = challengeTelemetry[slug] || stored[slug] || null;
        sendResponse({ ok: true, slug, telemetry: entry });
      }).catch(() => sendResponse({ ok: true, slug, telemetry: challengeTelemetry[slug] || null }));
      return true;
    }

    default:
      sendResponse({ ok: false, error: 'unknown_message' });
      return false;
  }
});

// Auto-clear stale challenge if all AlgoMind tabs were closed
let closeCheckTimer = null;
chrome.tabs.onRemoved.addListener((tabId) => {
  if (!state.active) return;
  if (tabId !== state.algomindTabId) return;
  if (closeCheckTimer) clearTimeout(closeCheckTimer);
  closeCheckTimer = setTimeout(async () => {
    closeCheckTimer = null;
    if (!state.active) return;
    const tabs = await chrome.tabs.query({}).catch(() => []);
    const hasAlgomind = tabs.some((t) => isAlgomindUrl(t.url || ''));
    if (!hasAlgomind) {
      log('All AlgoMind tabs closed — clearing stale challenge state.');
      await stopChallenge(null, { force: true });
    }
  }, 5000);
});

// ─── Startup ───────────────────────────────────────────────────────────────────
(async () => {
  await loadState();
  await loadTrackingState();
  if (state.active) {
    const stale = !state.lastHeartbeat || (Date.now() - state.lastHeartbeat > 60_000);
    if (stale) {
      log('Clearing stale challenge state on startup.');
      await stopChallenge(null, { force: true });
    } else {
      log('Resuming active challenge after service worker restart.');
      runHeartbeatLoop();
    }
  }
})();
