(function () {
  const params = new URLSearchParams(window.location.search);
  const site = params.get('site') || '';
  const reason = params.get('reason') || '';
  const strikes = params.get('strikes');
  const max = params.get('max');

  const reasonEl = document.getElementById('reason-text');
  const metaEl = document.getElementById('meta-box');

  if (reasonEl) {
    if (reason) {
      reasonEl.textContent = reason;
    } else if (site) {
      reasonEl.textContent = `${site} is blocked while an AlgoMind challenge is active.`;
    }
  }

  if (metaEl) {
    if (strikes && max) {
      metaEl.textContent = `Strike ${strikes} / ${max}${site ? ` · ${site}` : ''}`;
    } else if (site) {
      metaEl.textContent = `Blocked target: ${site}`;
    }
  }
})();
