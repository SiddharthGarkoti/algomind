/**
 * popup/popup.js — AlgoMind Companion Popup Logic
 * Reads state from chrome.storage.local, renders 10-step-capable strike bar,
 * and toggles optional practice auto-sync (Dashboard & Plan only).
 */

function renderStrikeTicks(container, maxStrikes) {
  if (!container) return;
  const segments = Math.min(Math.max(1, maxStrikes), 10);
  if (container.childElementCount === segments) return;
  container.innerHTML = '';
  for (let i = 0; i < segments; i++) {
    const tick = document.createElement('span');
    tick.className = 'strike-tick';
    container.appendChild(tick);
  }
}

async function renderPopup() {
  const data = await chrome.storage.local.get([
    'algomind_state',
    'algomind_auto_sync_enabled',
    'algomind_tracked_solves',
    'algomind_pending_accepted',
  ]);

  const state = data.algomind_state || { active: false, strikes: 0, maxStrikes: 10, partyCode: null };
  const autoSyncEnabled = data.algomind_auto_sync_enabled !== false;
  const trackedObj = (data.algomind_tracked_solves && typeof data.algomind_tracked_solves === 'object')
    ? data.algomind_tracked_solves
    : {};
  const pendingArr = Array.isArray(data.algomind_pending_accepted)
    ? data.algomind_pending_accepted
    : [];

  const badge            = document.getElementById('status-badge');
  const challengeSection = document.getElementById('challenge-section');
  const idleSection      = document.getElementById('idle-section');
  const partyCodeEl      = document.getElementById('party-code');
  const pctEl            = document.getElementById('strike-pct');
  const barEl            = document.getElementById('strike-progress-bar');
  const progressbarEl    = document.getElementById('strike-progressbar');
  const ticksEl          = document.getElementById('strike-ticks');
  const maxLabelEl       = document.getElementById('strike-max-label');
  const ratioEl          = document.getElementById('strike-ratio');
  const statusEl         = document.getElementById('strike-status-text');
  const toggleEl         = document.getElementById('auto-sync-toggle');
  const platformStateEl  = document.getElementById('platform-state');
  const queueCountEl     = document.getElementById('queue-count');
  const trackedCountEl   = document.getElementById('tracked-count');

  if (toggleEl) toggleEl.checked = autoSyncEnabled;

  if (state.active) {
    badge.textContent = 'Challenge';
    badge.className   = 'badge badge--challenge';
    challengeSection.classList.remove('hidden');
    idleSection.classList.add('hidden');

    if (partyCodeEl) partyCodeEl.textContent = state.partyCode || '-';

    const maxStrikes = Math.max(1, Math.min(20, Number(state.maxStrikes) || 10));
    const strikes = Math.max(0, Math.min(Number(state.strikes) || 0, maxStrikes));
    const pct = Math.min(100, Math.round((strikes / maxStrikes) * 100));

    renderStrikeTicks(ticksEl, maxStrikes);

    if (ratioEl) ratioEl.textContent = `${strikes} / ${maxStrikes}`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (maxLabelEl) maxLabelEl.textContent = `${maxStrikes} max`;
    if (progressbarEl) progressbarEl.setAttribute('aria-valuenow', String(pct));

    if (barEl) {
      barEl.style.width = `${pct}%`;
      if (pct < 40) barEl.style.background = '#6BBF97';
      else if (pct < 75) barEl.style.background = '#D4A85E';
      else barEl.style.background = '#D97777';
    }

    if (statusEl) {
      if (strikes === 0) {
        statusEl.textContent = 'Clean';
        statusEl.style.color = '#6BBF97';
      } else if (pct < 40) {
        statusEl.textContent = 'Warning';
        statusEl.style.color = '#D4A85E';
      } else if (pct < 100) {
        statusEl.textContent = 'High Risk';
        statusEl.style.color = '#D97777';
      } else {
        statusEl.textContent = 'Limit Reached';
        statusEl.style.color = '#D97777';
      }
    }
  } else {
    badge.textContent = autoSyncEnabled ? 'Sync Ready' : 'Standby';
    badge.className   = autoSyncEnabled ? 'badge badge--ready' : 'badge badge--standby';
    challengeSection.classList.add('hidden');
    idleSection.classList.remove('hidden');

    const trackedTotal = Object.keys(trackedObj).length;
    if (platformStateEl) platformStateEl.textContent = autoSyncEnabled ? 'Ready' : 'Paused';
    if (queueCountEl) queueCountEl.textContent = String(pendingArr.length);
    if (trackedCountEl) trackedCountEl.textContent = `${trackedTotal} watching`;
  }
}

document.getElementById('auto-sync-toggle')?.addEventListener('change', (e) => {
  const enabled = Boolean(e.target.checked);
  chrome.runtime.sendMessage({ type: 'ALGOMIND_SET_AUTO_SYNC', enabled }, () => {
    renderPopup();
  });
});

renderPopup();
setInterval(renderPopup, 3000);

chrome.storage.onChanged.addListener((changes) => {
  if (
    changes.algomind_state ||
    changes.algomind_auto_sync_enabled ||
    changes.algomind_tracked_solves ||
    changes.algomind_pending_accepted
  ) {
    renderPopup();
  }
});
