/**
 * popup/popup.js — AlgoMind FP Popup
 */

function renderStrikeTicks(container, maxStrikes) {
  if (!container) return;
  const count = Math.min(Math.max(1, maxStrikes), 10);
  if (container.childElementCount === count) return;
  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    el.className = 'strike-tick';
    container.appendChild(el);
  }
}

async function renderPopup() {
  const data = await chrome.storage.local.get(['algomind_state', 'algomind_auto_sync_enabled']);
  const state = data.algomind_state || { active: false, strikes: 0, maxStrikes: 10, partyCode: null };
  const autoSync = data.algomind_auto_sync_enabled !== false;

  const badge = document.getElementById('status-badge');
  const challengeSection = document.getElementById('challenge-section');
  const idleSection = document.getElementById('idle-section');
  const partyCodeEl = document.getElementById('party-code');
  const ratioEl = document.getElementById('strike-ratio');
  const pctEl = document.getElementById('strike-pct');
  const barEl = document.getElementById('strike-progress-bar');
  const trackEl = document.getElementById('strike-progressbar');
  const ticksEl = document.getElementById('strike-ticks');
  const stateEl = document.getElementById('strike-status-text');
  const toggleEl = document.getElementById('auto-sync-toggle');

  if (toggleEl) toggleEl.checked = autoSync;

  if (state.active) {
    badge.textContent = 'Active';
    badge.className = 'badge badge--active';
    challengeSection.classList.remove('hidden');
    idleSection.classList.add('hidden');

    if (partyCodeEl) partyCodeEl.textContent = state.partyCode || '-';

    const maxStrikes = Math.max(1, Math.min(50, Number(state.maxStrikes) || 10));
    const strikes = Math.max(0, Math.min(Number(state.strikes) || 0, maxStrikes));
    const pct = Math.min(100, Math.round((strikes / maxStrikes) * 100));

    renderStrikeTicks(ticksEl, maxStrikes);

    if (ratioEl) ratioEl.textContent = `${strikes} / ${maxStrikes}`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (trackEl) trackEl.setAttribute('aria-valuenow', String(pct));

    if (barEl) {
      barEl.style.width = `${pct}%`;
      if (pct < 40) barEl.style.background = '#6BBF97';
      else if (pct < 75) barEl.style.background = '#D4A85E';
      else barEl.style.background = '#D97777';
    }

    if (stateEl) {
      if (strikes === 0) {
        stateEl.textContent = 'Clean';
        stateEl.style.color = '#6BBF97';
      } else if (pct < 40) {
        stateEl.textContent = 'Warning';
        stateEl.style.color = '#D4A85E';
      } else if (pct < 100) {
        stateEl.textContent = 'High Risk';
        stateEl.style.color = '#D97777';
      } else {
        stateEl.textContent = 'Forfeited';
        stateEl.style.color = '#D97777';
      }
    }
  } else {
    badge.textContent = 'Idle';
    badge.className = 'badge badge--idle';
    challengeSection.classList.add('hidden');
    idleSection.classList.remove('hidden');
  }
}

document.getElementById('auto-sync-toggle')?.addEventListener('change', (e) => {
  chrome.runtime.sendMessage({ type: 'ALGOMIND_SET_AUTO_SYNC', enabled: Boolean(e.target.checked) }, renderPopup);
});

renderPopup();
setInterval(renderPopup, 2500);

chrome.storage.onChanged.addListener((changes) => {
  if (changes.algomind_state || changes.algomind_auto_sync_enabled) renderPopup();
});
