/**
 * popup/popup.js — AlgoMind Companion Popup Logic
 * Reads state from chrome.storage.local and lets user toggle optional practice auto-sync.
 */

async function renderPopup() {
  const data = await chrome.storage.local.get(['algomind_state', 'algomind_auto_sync_enabled']);
  const state = data.algomind_state || { active: false, strikes: 0, maxStrikes: 3, partyCode: null };
  const autoSyncEnabled = data.algomind_auto_sync_enabled !== false;

  const badge            = document.getElementById('status-badge');
  const challengeSection = document.getElementById('challenge-section');
  const idleSection      = document.getElementById('idle-section');
  const partyCodeEl      = document.getElementById('party-code');
  const pctEl            = document.getElementById('strike-pct');
  const barEl            = document.getElementById('strike-progress-bar');
  const ratioEl          = document.getElementById('strike-ratio');
  const statusEl         = document.getElementById('strike-status-text');
  const toggleEl         = document.getElementById('auto-sync-toggle');

  if (toggleEl) toggleEl.checked = autoSyncEnabled;

  if (state.active) {
    badge.textContent = 'Challenge';
    badge.className   = 'badge badge--active';
    challengeSection.classList.remove('hidden');
    idleSection.classList.add('hidden');

    partyCodeEl.textContent = state.partyCode || '—';

    const maxStrikes = Math.max(1, state.maxStrikes || 3);
    const strikes = Math.min(state.strikes || 0, maxStrikes);
    const pct = Math.min(100, Math.round((strikes / maxStrikes) * 100));

    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) {
      barEl.style.width = `${pct}%`;
      if (pct === 0) barEl.style.background = '#6BBF97';
      else if (pct < 60) barEl.style.background = '#D4A85E';
      else barEl.style.background = '#D97777';
    }
    if (ratioEl) ratioEl.textContent = `${strikes} / ${maxStrikes} Strikes`;
    if (statusEl) {
      if (pct === 0) {
        statusEl.textContent = 'Clean';
        statusEl.style.color = '#6BBF97';
      } else if (pct < 60) {
        statusEl.textContent = 'Warning';
        statusEl.style.color = '#D4A85E';
      } else if (pct < 100) {
        statusEl.textContent = 'High Alert';
        statusEl.style.color = '#D97777';
      } else {
        statusEl.textContent = 'Limit Hit';
        statusEl.style.color = '#D97777';
      }
    }
  } else {
    badge.textContent = autoSyncEnabled ? 'Sync Ready' : 'Standby';
    badge.className   = 'badge badge--inactive';
    challengeSection.classList.add('hidden');
    idleSection.classList.remove('hidden');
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
  if (changes.algomind_state || changes.algomind_auto_sync_enabled) renderPopup();
});
