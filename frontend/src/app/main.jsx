import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import '../styles/index.css';

/* ── Apply saved theme synchronously before paint ── */
const savedTheme = localStorage.getItem('theme');
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
const isDark = savedTheme ? savedTheme === 'dark' : prefersDark;
document.documentElement.classList.toggle('dark',  isDark);
document.documentElement.classList.toggle('light', !isDark);
document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

// Unconditionally purge legacy streak keys
try {
  localStorage.removeItem('algomind_streak_cache');
  localStorage.removeItem('algomind_app_streak');
  localStorage.removeItem('algomind_streak');
  sessionStorage.removeItem('algomind_streak_cache');
  sessionStorage.removeItem('algomind_app_streak');
} catch {}

// Global 60fps tactile shrink & bounce-back for buttons (passive, zero React re-renders)
let activePressEl = null;
const releasePressBounce = () => {
  if (!activePressEl) return;
  const el = activePressEl;
  activePressEl = null;
  if (el.disabled || el.getAttribute?.('aria-disabled') === 'true') return;
  el.classList.remove('btn-bounce-return');
  void el.offsetWidth;
  el.classList.add('btn-bounce-return');
  el.addEventListener('animationend', () => el.classList.remove('btn-bounce-return'), { once: true });
};
document.addEventListener('pointerdown', (e) => {
  const target = e.target?.closest?.('button, [role="button"], .btn-press');
  if (target && !target.disabled && target.getAttribute?.('aria-disabled') !== 'true') {
    activePressEl = target;
  }
}, { passive: true });
document.addEventListener('pointerup', releasePressBounce, { passive: true });
document.addEventListener('pointercancel', releasePressBounce, { passive: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
