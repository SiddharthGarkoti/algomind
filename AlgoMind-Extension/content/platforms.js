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

// ─── Restricted Path Definitions ───────────────────────────────────────────────
const RESTRICTED = {
  'leetcode.com': ['/solutions', '/discuss', '/explore'],
  'codeforces.com': ['/blog', '/tutorial', '/gym'],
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
  const path = window.location.pathname;
  return (RESTRICTED[platform] || []).some((r) => path.startsWith(r));
}

// ─── Overlay UI ────────────────────────────────────────────────────────────────
let overlayEl = null;

function showWarningOverlay(message) {
  if (overlayEl) return; // Don't duplicate
  overlayEl = document.createElement('div');
  overlayEl.id = 'algomind-violation-overlay';
  overlayEl.innerHTML = `
    <div class="algomind-overlay-inner">
      <div class="algomind-logo">⚠️ AlgoMind Fair Play</div>
      <div class="algomind-message">${message}</div>
      <div class="algomind-sub">Return to the problem tab immediately to avoid a strike.</div>
    </div>
  `;
  document.body.appendChild(overlayEl);
  log('Warning overlay shown.');
}

function hideWarningOverlay() {
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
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

function showSyncBanner(text) {
  try {
    const existing = document.getElementById('algomind-sync-banner');
    if (existing) existing.remove();
    const banner = document.createElement('div');
    banner.id = 'algomind-sync-banner';
    banner.style.cssText =
      'position:fixed;top:16px;right:16px;z-index:2147483647;padding:10px 14px;border-radius:10px;' +
      'background:#121215;color:#F4F4F5;border:1px solid rgba(107,191,151,0.45);' +
      'font:600 12px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 12px 30px -12px rgba(0,0,0,0.65);';
    banner.textContent = text;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 3500);
  } catch { }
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
    }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.recorded) {
        showSyncBanner(`AlgoMind: ${title} accepted — syncing progress`);
      }
    });
  } catch { }
}

function armSubmissionWatch(slug) {
  if (!slug) return;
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
      lcSlugTracked = Boolean(res?.tracked || res?.challengeActive);
      log('Track check for', slug, '=>', res);
    });
  } catch { }
}

// Arm ONLY when user actually submits (prevents false positives on previously solved problems)
document.addEventListener('click', (e) => {
  if (currentPlatform() !== 'leetcode.com') return;
  const slug = getLeetCodeSlug();
  if (!slug) return;
  const btn = e.target?.closest?.('button, [role="button"]');
  if (!btn) return;
  const locator = btn.getAttribute('data-e2e-locator') || '';
  const text = (btn.textContent || '').trim();
  if (locator === 'console-submit-button' || /^submit$/i.test(text)) {
    armSubmissionWatch(slug);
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

  if (isRestrictedPath(platform)) {
    const message = `🚫 This page (${window.location.pathname}) is restricted during an AlgoMind challenge.`;
    showWarningOverlay(message);
    reportViolation(`Visited restricted page: ${window.location.href}`);
  } else {
    hideWarningOverlay();
  }

  refreshTrackFlagForSlug();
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
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// Also handle browser history API changes
window.addEventListener('popstate', runCheck);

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
    const max = msg.maxStrikes || 3;
    const pct = Math.min(100, Math.round((msg.strikes / max) * 100));
    banner.textContent = `AlgoMind Fair Play: ${pct}% Strike Limit Hit (${msg.strikes}/${max}) — ${msg.reason}`;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 5000);
  }
});

// ─── Initial Check ─────────────────────────────────────────────────────────────
runCheck();
log('Platform monitor active on:', window.location.hostname);
