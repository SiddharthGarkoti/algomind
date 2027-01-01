/**
 * content/platforms.js — AlgoMind Platform Monitor
 *
 * Runs on LeetCode & Codeforces tabs.
 * Responsibilities:
 *  - Monitor navigation to restricted sections via MutationObserver + URL checks.
 *  - Inject in-page warning overlays when a violation is about to happen.
 *  - Relay violation details to the background service worker.
 */

const DEBUG = false; // Set to true for local development
const log = (...args) => DEBUG && console.log('[AlgoMind Platform]', ...args);

// ─── Restricted Path Definitions (segment-matched, catches /problems/<slug>/solutions/) ─
const RESTRICTED_REGEX = {
  'leetcode.com': /(^|\/)(solutions|discuss|explore|companies|editorial)(\/|$)/i,
  'codeforces.com': /(^|\/)(blog|tutorial|gym|comment|standings|hacks|editorial)(\/|$)/i,
};

// ─── Determine Current Platform ────────────────────────────────────────────────
function currentPlatform() {
  const host = window.location.hostname;
  if (host.includes('leetcode.com')) return 'leetcode.com';
  if (host.includes('codeforces.com')) return 'codeforces.com';
  return null;
}

// ─── Check if Current URL is Restricted ────────────────────────────────────────
function isRestrictedPath(platform) {
  let path = window.location.pathname || '';
  try { path = decodeURIComponent(path); } catch { }
  const rx = RESTRICTED_REGEX[platform];
  return rx ? rx.test(path.toLowerCase()) : false;
}

// ─── Overlay UI ────────────────────────────────────────────────────────────────
let overlayEl = null;

function getSafeProblemRedirectUrl() {
  const host = window.location.hostname;
  const path = window.location.pathname || '';
  if (host.includes('leetcode.com')) {
    const m = path.match(/^\/problems\/([^/?#]+)/i);
    if (m) return `https://leetcode.com/problems/${m[1]}/description/`;
  }
  if (host.includes('codeforces.com')) {
    const m1 = path.match(/^\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)/i);
    if (m1) return `https://codeforces.com/contest/${m1[1]}/problem/${m1[2]}`;
    const m2 = path.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/i);
    if (m2) return `https://codeforces.com/problemset/problem/${m2[1]}/${m2[2]}`;
  }
  try {
    const saved = sessionStorage.getItem('algomind_last_safe_url');
    if (saved) return saved;
  } catch { }
  return null;
}

function redirectBackToProblem() {
  const target = getSafeProblemRedirectUrl();
  if (target && target !== window.location.href) {
    window.location.replace(target);
  } else if (window.history.length > 1) {
    window.history.back();
  }
}

let autoRedirectTimer = null;

function showWarningOverlay(message) {
  if (overlayEl) return; // Don't duplicate
  const safeTarget = getSafeProblemRedirectUrl();
  overlayEl = document.createElement('div');
  overlayEl.id = 'algomind-violation-overlay';
  overlayEl.innerHTML = `
    <div class="algomind-overlay-inner">
      <div class="algomind-icon-wrap" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      </div>
      <div class="algomind-logo">Restricted During Challenge</div>
      <div class="algomind-message">${message}</div>
      <div class="algomind-sub">Redirecting back to the problem page...</div>
      <button type="button" id="algomind-back-btn" style="margin-top:16px;padding:8px 16px;border-radius:8px;border:1px solid rgba(255,255,255,0.16);background:#F4F4F5;color:#09090B;font:600 12px/1 system-ui,-apple-system,sans-serif;cursor:pointer;">
        ${safeTarget ? 'Back to Problem' : 'Go Back'}
      </button>
    </div>
  `;
  document.body.appendChild(overlayEl);
  overlayEl.querySelector('#algomind-back-btn')?.addEventListener('click', () => {
    if (autoRedirectTimer) { clearTimeout(autoRedirectTimer); autoRedirectTimer = null; }
    redirectBackToProblem();
  });

  if (autoRedirectTimer) clearTimeout(autoRedirectTimer);
  autoRedirectTimer = setTimeout(() => {
    autoRedirectTimer = null;
    getChallengeActiveState((active) => {
      if (active) redirectBackToProblem();
      else hideWarningOverlay();
    });
  }, 500);
  log('Warning overlay shown.');
}

function hideWarningOverlay() {
  if (autoRedirectTimer) {
    clearTimeout(autoRedirectTimer);
    autoRedirectTimer = null;
  }
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
  // Also remove any orphaned overlay DOM nodes left by a previously reloaded extension version
  document.querySelectorAll('#algomind-violation-overlay').forEach((el) => el.remove());
}

function getChallengeActiveState(cb) {
  if (!chrome.runtime?.id) { cb(false); return; }
  try {
    chrome.storage.local.get('algomind_state', (data) => {
      if (chrome.runtime.lastError) { cb(false); return; }
      const s = data?.algomind_state;
      // Strict guard: only active when flag is true, a partyCode exists, AND heartbeat is fresh (< 30s)
      const hasRoom = Boolean(s?.partyCode && String(s.partyCode).trim());
      const isFresh = Boolean(s?.lastHeartbeat && (Date.now() - s.lastHeartbeat < 30_000));
      cb(Boolean(s?.active === true && hasRoom && isFresh));
    });
  } catch {
    cb(false);
  }
}

// ─── Notify Background of Violation ────────────────────────────────────────────
function reportViolation(reason) {
  log('Reporting violation to BG:', reason);
  if (!chrome.runtime?.id) return;
  try {
    chrome.runtime.sendMessage({ type: 'ALGOMIND_PLATFORM_VIOLATION', reason }, () => {
      if (chrome.runtime.lastError) log('Violation send fail:', chrome.runtime.lastError.message);
    });
  } catch { }
}

// ─── LeetCode Submission Watcher (DOM-only, zero extra API calls) ─────────────
const SUBMIT_ARM_WINDOW_MS = 45_000;
const ACCEPTED_DEDUPE_MS = 15_000;
const MUTATION_THROTTLE_MS = 250;
let submitArmedUntil = 0;
let submitArmedSlug = '';
let preSubmitPath = '';
let preSubmitResultEl = null;
let sawPendingState = false;
let lastMutationCheckAt = 0;
let lastReportedSlug = '';
let lastReportedAt = 0;
let lcSlugTracked = false;
let lastCheckedTrackSlug = '';
let acceptedPollTimer = null;

function getLeetCodeSlug() {
  const m = window.location.pathname.match(/^\/problems\/([^/?#]+)/i);
  return m ? m[1].toLowerCase() : '';
}

function getLeetCodeTitle(slug) {
  const titleEl =
    document.querySelector(`[data-cy="question-title"]`) ||
    document.querySelector(`a[href="/problems/${slug}/"]`) ||
    document.querySelector(`a[href^="/problems/${slug}/description"]`);
  const raw = titleEl?.textContent?.trim() || '';
  if (raw) {
    return raw.replace(/^\d+\.\s*/, '').trim();
  }
  const docTitle = (document.title || '').replace(/\s*-\s*LeetCode\s*$/i, '').trim();
  if (docTitle && !/^leetcode$/i.test(docTitle)) {
    return docTitle.replace(/^\d+\.\s*/, '').trim();
  }
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// ─── Silent Solved-Badge Detector (when opening an already-solved LC problem) ──
const seenSolvedOnPage = new Set();

function isLeetCodePageMarkedSolved(slug) {
  if (!slug) return false;
  // LeetCode renders a small "Solved" label + checkmark icon in the problem header
  const headerArea = document.querySelector('[data-cy="question-title"]')?.closest('div')?.parentElement || document.querySelector('main') || document.body;
  if (!headerArea) return false;

  const candidates = headerArea.querySelectorAll('div, span');
  for (const el of candidates) {
    if (el.children.length > 2) continue;
    const txt = (el.textContent || '').trim();
    if (txt === 'Solved' && el.getBoundingClientRect().width > 0) {
      return true;
    }
  }
  return false;
}

function checkPassiveSolvedLeetCode() {
  if (currentPlatform() !== 'leetcode.com') return;
  getChallengeActiveState((isActive) => {
    // NEVER check or sync solved submissions during an active challenge
    if (isActive) return;
    const slug = getLeetCodeSlug();
    if (!slug || seenSolvedOnPage.has(slug)) return;
    if (!isLeetCodePageMarkedSolved(slug)) return;

    seenSolvedOnPage.add(slug);
    if (!chrome.runtime?.id) return;
    try {
      chrome.runtime.sendMessage({
        type: 'ALGOMIND_SOLVED_SEEN',
        platform: 'leetcode',
        slug,
        title: getLeetCodeTitle(slug),
        silent: true,
      }, () => {
        if (chrome.runtime.lastError) { }
      });
    } catch { }
  });
}

function findSubmissionResultEl() {
  const exactEl = document.querySelector('[data-e2e-locator="submission-result"]');
  if (exactEl) return exactEl;
  const fallbackEls = document.querySelectorAll('span[class*="green"], div[class*="green"]');
  for (const el of fallbackEls) {
    const txt = (el.textContent || '').trim();
    if (/^accepted$/i.test(txt) && el.closest('[class*="submission"], main, [role="tabpanel"]')) {
      return el;
    }
  }
  return null;
}

function hasFreshAcceptedVerdict() {
  const resultEl = findSubmissionResultEl();
  const path = window.location.pathname;

  if (!resultEl) {
    // Result disappeared or judging started — clear gate so next Accepted counts as fresh
    sawPendingState = true;
    return false;
  }

  const txt = (resultEl.textContent || '').trim();
  if (!/^accepted$/i.test(txt)) {
    // Saw "Judging", "Wrong Answer", etc. — next "Accepted" is guaranteed fresh
    sawPendingState = true;
    return false;
  }

  // Prevent false positive from an OLD already-Accepted panel still open when Submit was clicked
  const isNewSubmissionRoute = /\/submissions\/\d+/i.test(path) && path !== preSubmitPath;
  const isNewDomNode = resultEl !== preSubmitResultEl;
  return isNewSubmissionRoute || isNewDomNode || sawPendingState;
}

function checkLeetCodeAccepted() {
  const slug = getLeetCodeSlug();
  if (!slug) return;
  if (Date.now() > submitArmedUntil || submitArmedSlug !== slug) return;
  getChallengeActiveState((isActive) => {
    // Never auto-check/submit answers during an active challenge
    if (isActive) {
      submitArmedUntil = 0;
      if (acceptedPollTimer) { clearInterval(acceptedPollTimer); acceptedPollTimer = null; }
      return;
    }
    if (!hasFreshAcceptedVerdict()) return;

    const now = Date.now();
    if (lastReportedSlug === slug && now - lastReportedAt < ACCEPTED_DEDUPE_MS) return;
    lastReportedSlug = slug;
    lastReportedAt = now;
    submitArmedUntil = 0;

    if (acceptedPollTimer) { clearInterval(acceptedPollTimer); acceptedPollTimer = null; }
    if (!chrome.runtime?.id) return;

    const title = getLeetCodeTitle(slug);
    try {
      chrome.runtime.sendMessage({
        type: 'ALGOMIND_SUBMISSION_ACCEPTED',
        platform: 'leetcode',
        slug,
        title,
        url: `https://leetcode.com/problems/${slug}/`,
      }, () => {
        if (chrome.runtime.lastError) return;
      });
    } catch { }
  });
}

function armSubmissionWatch(slug) {
  if (!slug) return;
  getChallengeActiveState((isActive) => {
    if (isActive) return;
    submitArmedSlug = slug;
    submitArmedUntil = Date.now() + SUBMIT_ARM_WINDOW_MS;
    preSubmitPath = window.location.pathname;
    preSubmitResultEl = findSubmissionResultEl();
    sawPendingState = !preSubmitResultEl;
    if (acceptedPollTimer) clearInterval(acceptedPollTimer);
    // Lightweight short poll ONLY for 45s after clicking Submit (zero network calls)
    acceptedPollTimer = setInterval(() => {
      if (Date.now() > submitArmedUntil) {
        clearInterval(acceptedPollTimer);
        acceptedPollTimer = null;
        return;
      }
      checkLeetCodeAccepted();
    }, 750);
  });
}

function refreshTrackFlagForSlug() {
  if (currentPlatform() !== 'leetcode.com') return;
  const slug = getLeetCodeSlug();
  if (!slug || slug === lastCheckedTrackSlug) return;
  lastCheckedTrackSlug = slug;
  submitArmedUntil = 0;
  if (!chrome.runtime?.id) return;
  try {
    chrome.runtime.sendMessage({ type: 'ALGOMIND_SHOULD_TRACK_SLUG', slug }, (res) => {
      if (chrome.runtime.lastError) return;
      lcSlugTracked = Boolean(res?.trackOnSubmit);
      log('Track check for', slug, '=>', res);
    });
  } catch { }
}

// ─── Codeforces Submission Watcher (DOM-only, practice Dashboard/Plan only) ──
const CF_ARM_WINDOW_MS = 2 * 60 * 1000;
const CF_PENDING_KEY = 'algomind_cf_pending_submit';

function getCodeforcesProblemInfo() {
  const path = window.location.pathname;
  const m1 = path.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/i);
  const m2 = path.match(/^\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)/i);
  const m = m1 || m2;
  if (!m) return null;
  const contestId = m[1];
  const index = m[2].toUpperCase();
  const slug = `${contestId}-${index}`.toLowerCase();
  const titleEl = document.querySelector('.problem-statement .header .title');
  const rawTitle = titleEl?.textContent?.trim() || '';
  const title = rawTitle ? rawTitle.replace(/^[A-Za-z0-9]+\.\s*/, '').trim() : `CF ${contestId}${index}`;
  return {
    contestId,
    index,
    slug,
    title,
    url: `https://codeforces.com/problemset/problem/${contestId}/${index}`,
  };
}

function isCodeforcesStatusPage() {
  return /^\/(problemset\/status|contest\/\d+\/(my|status)|submissions\/)/i.test(window.location.pathname);
}

function armCodeforcesSubmit() {
  const info = getCodeforcesProblemInfo();
  if (!info || !chrome.runtime?.id) return;
  chrome.runtime.sendMessage({ type: 'ALGOMIND_SHOULD_TRACK_SLUG', slug: info.slug }, (res) => {
    if (chrome.runtime.lastError || !res?.trackOnSubmit) return;
    chrome.storage.local.set({
      [CF_PENDING_KEY]: { ...info, ts: Date.now(), seenIds: getCurrentCfRowIds() },
    });
  });
}

function getCurrentCfRowIds() {
  const ids = [];
  document.querySelectorAll('tr[data-submission-id]').forEach((tr) => {
    const id = tr.getAttribute('data-submission-id');
    if (id) ids.push(id);
  });
  return ids.slice(0, 30);
}

let cfChecking = false;
function checkCodeforcesAccepted() {
  if (currentPlatform() !== 'codeforces.com' || !isCodeforcesStatusPage()) return;
  if (cfChecking || !chrome.runtime?.id) return;
  cfChecking = true;

  chrome.storage.local.get(CF_PENDING_KEY, (data) => {
    const pending = data?.[CF_PENDING_KEY];
    if (!pending || Date.now() - (pending.ts || 0) > CF_ARM_WINDOW_MS) {
      if (pending) chrome.storage.local.remove(CF_PENDING_KEY);
      cfChecking = false;
      return;
    }

    const seenSet = new Set(pending.seenIds || []);
    const targetToken = `${pending.contestId}${pending.index}`.toLowerCase();
    const targetHref = `/problem/${pending.contestId}/${pending.index}`.toLowerCase();
    const rows = document.querySelectorAll('tr[data-submission-id]');

    for (const tr of rows) {
      const subId = tr.getAttribute('data-submission-id') || '';
      if (subId && seenSet.has(subId)) continue;

      const problemLink = tr.querySelector('td a[href*="/problem/"]');
      const href = (problemLink?.getAttribute('href') || '').toLowerCase();
      const linkText = (problemLink?.textContent || '').replace(/\s+/g, '').toLowerCase();
      const matchesProblem = href.includes(targetHref) || linkText.startsWith(targetToken);
      if (!matchesProblem) continue;

      const verdictCell = tr.querySelector('td.status-verdict-cell, td[submissionid]');
      const acceptedSpan = verdictCell?.querySelector('.verdict-accepted');
      const verdictText = (acceptedSpan?.textContent || verdictCell?.textContent || '').trim();
      if (acceptedSpan || /^accepted$/i.test(verdictText)) {
        chrome.storage.local.remove(CF_PENDING_KEY);
        chrome.runtime.sendMessage({
          type: 'ALGOMIND_SUBMISSION_ACCEPTED',
          platform: 'codeforces',
          slug: pending.slug,
          title: pending.title,
          url: pending.url,
          source: 'dashboard',
        }, () => {
          if (chrome.runtime.lastError) return;
        });
        break;
      }
      break;
    }
    cfChecking = false;
  });
}

// Arm ONLY when user actually submits (prevents false positives on previously solved problems)
document.addEventListener('click', (e) => {
  const plat = currentPlatform();
  if (plat === 'leetcode.com') {
    const slug = getLeetCodeSlug();
    if (!slug) return;
    const btn = e.target?.closest?.('button, [role="button"]');
    if (!btn) return;
    const locator = btn.getAttribute('data-e2e-locator') || '';
    const text = (btn.textContent || '').trim();
    if (locator === 'console-submit-button' || /^submit$/i.test(text)) {
      armSubmissionWatch(slug);
    }
  } else if (plat === 'codeforces.com') {
    const btn = e.target?.closest?.('input[type="submit"], button[type="submit"], input.submit');
    if (btn && getCodeforcesProblemInfo()) {
      getChallengeActiveState((isActive) => {
        if (!isActive) armCodeforcesSubmit();
      });
    }
  }
}, true);

document.addEventListener('submit', () => {
  if (currentPlatform() === 'codeforces.com' && getCodeforcesProblemInfo()) {
    getChallengeActiveState((isActive) => {
      if (!isActive) armCodeforcesSubmit();
    });
  }
}, true);

document.addEventListener('keydown', (e) => {
  if (currentPlatform() !== 'leetcode.com') return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    const slug = getLeetCodeSlug();
    if (slug) armSubmissionWatch(slug);
  }
}, true);

// ─── Main Check Logic ───────────────────────────────────────────────────────────
function runCheck() {
  const platform = currentPlatform();
  if (!platform) return;

  const restricted = isRestrictedPath(platform);

  // Track last safe problem URL so restricted pages can always return the user cleanly
  if (!restricted) {
    try { sessionStorage.setItem('algomind_last_safe_url', window.location.href); } catch { }
    hideWarningOverlay();
  } else {
    // ONLY enforce overlays / redirects / strikes when a Challenge is actively running!
    // Never interfere with LeetCode/Codeforces contests, solutions, or normal browsing when inactive.
    getChallengeActiveState((isActive) => {
      if (!isActive) {
        hideWarningOverlay();
        return;
      }
      const message = `${window.location.pathname} is unavailable during an active AlgoMind challenge.`;
      showWarningOverlay(message);
      reportViolation(`Visited restricted page: ${window.location.href}`);
    });
  }

  refreshTrackFlagForSlug();
  if (platform === 'leetcode.com' && getLeetCodeSlug()) {
    setTimeout(checkPassiveSolvedLeetCode, 1500);
    setTimeout(checkPassiveSolvedLeetCode, 3800);
  }
  if (platform === 'codeforces.com' && isCodeforcesStatusPage()) {
    checkCodeforcesAccepted();
    setTimeout(checkCodeforcesAccepted, 3000);
    setTimeout(checkCodeforcesAccepted, 7000);
  }
}

// Immediately hide/update overlay if challenge state flips in storage
if (chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.algomind_state) {
      const next = changes.algomind_state.newValue;
      if (!next?.active) hideWarningOverlay();
      else runCheck();
    }
  });
}

// ─── URL Change Observer (SPA-safe) ────────────────────────────────────────────
let lastUrl = window.location.href;

// Monitor DOM mutations for SPA navigation changes and armed Accepted result
const observer = new MutationObserver(() => {
  const current = window.location.href;
  if (current !== lastUrl) {
    lastUrl = current;
    log('URL changed to:', current);
    runCheck();
  }
  if (submitArmedUntil > Date.now()) {
    const now = Date.now();
    if (now - lastMutationCheckAt >= MUTATION_THROTTLE_MS) {
      lastMutationCheckAt = now;
      checkLeetCodeAccepted();
    }
  }
  if (currentPlatform() === 'codeforces.com' && isCodeforcesStatusPage()) {
    const now = Date.now();
    if (now - lastMutationCheckAt >= 1200) {
      lastMutationCheckAt = now;
      checkCodeforcesAccepted();
    }
  }
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// Also handle browser history API changes
window.addEventListener('popstate', runCheck);

// ─── Privacy-Safe Challenge Activity Telemetry (NO key values / NO clipboard text) ─
// Active ONLY during opted-in AlgoMind challenges. Tracks only timestamps & integer counts.
const challengeTel = {}; // { [slug]: { openedAt, wasAlreadySolved, typingCount, pasteCount, lastActivityAt, dirty } }

function getActiveProblemSlug() {
  const plat = currentPlatform();
  if (plat === 'leetcode.com') return getLeetCodeSlug();
  if (plat === 'codeforces.com') return getCodeforcesProblemInfo()?.slug || null;
  return null;
}

function ensureTelEntry(slug) {
  if (!slug) return null;
  if (!challengeTel[slug]) {
    challengeTel[slug] = {
      openedAt: Date.now(),
      wasAlreadySolved: currentPlatform() === 'leetcode.com' ? isLeetCodePageMarkedSolved(slug) : false,
      typingCount: 0,
      pasteCount: 0,
      lastActivityAt: Date.now(),
      dirty: true,
    };
    flushChallengeTelemetry(slug);
  }
  return challengeTel[slug];
}

function flushChallengeTelemetry(slug) {
  const entry = challengeTel[slug];
  if (!entry || !entry.dirty || !chrome.runtime?.id) return;
  entry.dirty = false;
  try {
    chrome.runtime.sendMessage({
      type: 'ALGOMIND_CHALLENGE_TELEMETRY',
      slug,
      telemetry: {
        openedAt: entry.openedAt,
        wasAlreadySolved: Boolean(entry.wasAlreadySolved),
        typingCount: entry.typingCount,
        pasteCount: entry.pasteCount,
        lastActivityAt: entry.lastActivityAt,
      },
    }, () => { if (chrome.runtime.lastError) return; });
  } catch { }
}

// Count typing & paste EVENTS only — NEVER read e.key, e.target.value, or clipboardData
document.addEventListener('keydown', () => {
  const slug = getActiveProblemSlug();
  if (!slug) return;
  getChallengeActiveState((isActive) => {
    if (!isActive) return;
    const entry = ensureTelEntry(slug);
    entry.typingCount += 1;
    entry.lastActivityAt = Date.now();
    entry.dirty = true;
  });
}, true);

document.addEventListener('paste', () => {
  const slug = getActiveProblemSlug();
  if (!slug) return;
  getChallengeActiveState((isActive) => {
    if (!isActive) return;
    const entry = ensureTelEntry(slug);
    entry.pasteCount += 1;
    entry.lastActivityAt = Date.now();
    entry.dirty = true;
    flushChallengeTelemetry(slug);
  });
}, true);

// Periodically flush dirty counters every 2.5s while a challenge is active
setInterval(() => {
  const slug = getActiveProblemSlug();
  if (!slug) return;
  getChallengeActiveState((isActive) => {
    if (!isActive) return;
    ensureTelEntry(slug);
    flushChallengeTelemetry(slug);
  });
}, 2500);

// Override pushState/replaceState to catch programmatic navigation
const _push = history.pushState.bind(history);
const _replace = history.replaceState.bind(history);
history.pushState = (...args) => { _push(...args); runCheck(); };
history.replaceState = (...args) => { _replace(...args); runCheck(); };

// ─── Listen for Violation Count Updates from Background ────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'ALGOMIND_VIOLATION') {
    const banner = document.createElement('div');
    banner.id = `algomind-strike-banner-${Date.now()}`;
    banner.className = 'algomind-strike-banner';
    const max = msg.maxStrikes || 10;
    const pct = Math.min(100, Math.round((msg.strikes / max) * 100));
    banner.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
        <line x1="12" y1="9" x2="12" y2="13"></line>
        <line x1="12" y1="17" x2="12.01" y2="17"></line>
      </svg>
      <span></span>
    `;
    const span = banner.querySelector('span');
    if (span) span.textContent = `Strike ${msg.strikes}/${max} (${pct}%) — ${msg.reason}`;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 5000);
  }
});

// Also remove any stale overlay on load if no challenge is running
getChallengeActiveState((isActive) => {
  if (!isActive) hideWarningOverlay();
});

// ─── AI Browser / Gemini / Comet Overlay & Side-Panel Guard (Active Challenge Only) ─
const AI_BROWSER_PATTERNS = [
  { name: 'Perplexity Comet', re: /\bcomet\b/i },
  { name: 'ChatGPT Atlas', re: /\bchatgpt[\s_-]*atlas\b/i },
  { name: 'Dia Browser', re: /\bdia\/\d|\bdiabrowser\b/i },
  { name: 'Fellou AI Browser', re: /\bfellou\b/i },
  { name: 'Strawberry AI Browser', re: /\bstrawberry\b/i },
  { name: 'SigmaOS', re: /\bsigmaos\b/i },
];

const AI_DOM_SELECTORS = [
  { name: 'Chrome Gemini overlay', sel: '#glic-overlay, [data-glic], iframe[src*="glic"], iframe[src*="gemini.google.com"]' },
  { name: 'Reading Mode AI panel', sel: 'read-anything-app, [data-read-anything]' },
  { name: 'Perplexity Comet assistant', sel: '[data-perplexity-comet], [data-comet-assistant], comet-sidebar, iframe[src*="perplexity.ai"]' },
  { name: 'ChatGPT / AI assistant overlay', sel: 'chatgpt-atlas-sidebar, iframe[src*="chatgpt.com"], iframe[src*="claude.ai"], [aria-label*="Comet Assistant" i]' },
];

let lastAiCheckStrikeAt = 0;
let sidePanelBlurTimer = null;
let lastSidePanelStrikeAt = 0;
const AI_CHECK_COOLDOWN_MS = 8000;
const SIDE_PANEL_BLUR_MS = 1200;
const SIDE_PANEL_COOLDOWN_MS = 5000;

function detectAiBrowserName() {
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

function detectInjectedAiOverlay() {
  for (const item of AI_DOM_SELECTORS) {
    try {
      const el = document.querySelector(item.sel);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return item.name;
    } catch { }
  }
  return null;
}

function runAiGuardCheck() {
  getChallengeActiveState((isActive) => {
    if (!isActive) return;
    const now = Date.now();
    if (now - lastAiCheckStrikeAt < AI_CHECK_COOLDOWN_MS) return;

    const aiBrowser = detectAiBrowserName();
    if (aiBrowser) {
      lastAiCheckStrikeAt = now;
      showWarningOverlay(`${aiBrowser} is blocked during active AlgoMind challenges. Switch to a standard browser (Chrome, Firefox, Edge, Brave, or Safari).`);
      reportViolation(`AI browser detected during challenge: ${aiBrowser}`);
      return;
    }

    const aiOverlay = detectInjectedAiOverlay();
    if (aiOverlay) {
      lastAiCheckStrikeAt = now;
      showWarningOverlay(`${aiOverlay} detected. Disable browser AI assistants during active challenges.`);
      reportViolation(`AI assistant overlay detected: ${aiOverlay}`);
    }
  });
}

// Detect focus leaving the page into a native side panel (e.g. Chrome Gemini / Reading Mode / Copilot)
// while the tab itself remains visible. Only active during opted-in challenges.
window.addEventListener('blur', () => {
  if (sidePanelBlurTimer) clearTimeout(sidePanelBlurTimer);
  sidePanelBlurTimer = setTimeout(() => {
    sidePanelBlurTimer = null;
    if (document.visibilityState !== 'visible' || document.hasFocus()) return;
    const now = Date.now();
    if (now - lastSidePanelStrikeAt < SIDE_PANEL_COOLDOWN_MS) return;
    getChallengeActiveState((isActive) => {
      if (!isActive) return;
      lastSidePanelStrikeAt = Date.now();
      reportViolation('Focus moved to browser side panel or AI overlay (e.g. Gemini / Reading Mode)');
    });
  }, SIDE_PANEL_BLUR_MS);
});

window.addEventListener('focus', () => {
  if (sidePanelBlurTimer) {
    clearTimeout(sidePanelBlurTimer);
    sidePanelBlurTimer = null;
  }
});

setInterval(runAiGuardCheck, 3000);

// ─── Initial Check ─────────────────────────────────────────────────────────────
runCheck();
runAiGuardCheck();
log('Platform monitor active on:', window.location.hostname);
