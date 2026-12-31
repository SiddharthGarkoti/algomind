import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import VersusTab from './VersusTab.jsx';
import {
  dispatchChallengeStart,
  dispatchChallengeEnd,
  listenToExtension,
  useExtensionPulse,
  reportStrikeToBackend,
  requestChallengeTelemetry,
} from '../../hooks/useAlgoMindExtension.js';
import { useAlgoMindExtension } from '../../hooks/useAlgoMindExtension.js';

/* ── Shared monotone + light purple theme tokens ────────────────── */
function useTheme(isDark) {
  return {
    bg: isDark ? '#09090B' : '#EDEDEF',
    surface: isDark
      ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
      : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)',
    surfSolid: isDark ? '#111113' : '#F5F5F7',
    surfLow: isDark ? '#18181B' : '#EAEAEF',
    glass: isDark
      ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
      : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)',
    border: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)',
    textPri: isDark ? '#F4F4F5' : '#09090B',
    textSec: isDark ? '#A1A1AA' : '#52525B',
    accent: isDark ? '#A78BFA' : '#7C3AED',
    btnBg: isDark ? '#F4F4F5' : '#FFFFFF',
    btnFg: isDark ? '#09090B' : '#18181B',
  };
}

/* ── Floating monotone card ──────────────────────────────────────── */
function GlassCard({ children, className = '', style = {}, isDark }) {
  const t = useTheme(isDark);
  return (
    <div
      className={`rounded-2xl overflow-hidden dash-card-hover ${className}`}
      style={{
        background: t.surface,
        border: `1px solid ${t.border}`,
        boxShadow: isDark
          ? '0 12px 30px -16px rgba(0,0,0,0.65)'
          : '0 8px 24px -12px rgba(9,9,11,0.09)',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/* ── Difficulty badge ────────────────────────────────────────────── */
const DIFF_COLOR = { easy: '#5FA885', medium: '#D4A85E', hard: '#D97777' };
function DiffBadge({ diff }) {
  const c = DIFF_COLOR[diff] ?? '#A78BFA';
  return (
    <span className="text-xs font-bold px-2 py-0.5 rounded-full uppercase"
      style={{ background: `${c}18`, color: c }}>
      {diff}
    </span>
  );
}

/* ── Countdown timer ─────────────────────────────────────────────── */
function Countdown({ seconds, isDark }) {
  const t = useTheme(isDark);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const fmt = (n) => String(n).padStart(2, '0');
  const urgent = seconds < 300;
  return (
    <div className="flex items-center gap-1.5">
      <span className="material-symbols-outlined text-sm" style={{ color: urgent ? '#D97777' : '#A78BFA' }}>timer</span>
      <span className="font-mono font-bold text-sm" style={{ color: urgent ? '#D97777' : t.textPri }}>
        {h > 0 && `${fmt(h)}:`}{fmt(m)}:{fmt(s)}
      </span>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Contest Tab — placeholder
══════════════════════════════════════════════════════════════════ */
function ContestTab({ isDark }) {
  const t = useTheme(isDark);
  const contests = [
    {
      title: 'Weekly Contest',
      schedule: 'Every Sunday · 1.5 hours · 4 problems',
      status: 'Scheduled',
      emptyTitle: 'No active weekly round',
      emptyDesc: 'Rankings and problem sets open here when the next round starts.',
      icon: 'calendar_month',
      accentBg: isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)',
      accentFg: t.accent,
    },
    {
      title: 'Monthly Grand Prix',
      schedule: 'Last Sunday · 3 hours · 6 problems',
      status: 'Coming Soon',
      emptyTitle: 'No active monthly round',
      emptyDesc: 'Extended rated contest series with leaderboard snapshots.',
      icon: 'flag',
      accentBg: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.05)',
      accentFg: t.textPri,
    },
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 page-enter">
      {contests.map((c) => (
        <GlassCard key={c.title} isDark={isDark} className="p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3 pb-4" style={{ borderBottom: `1px solid ${t.border}` }}>
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: c.accentBg, border: `1px solid ${t.border}` }}>
                <span className="material-symbols-outlined !text-[20px]" style={{ color: c.accentFg }}>{c.icon}</span>
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold truncate" style={{ color: t.textPri }}>{c.title}</h3>
                <p className="text-xs font-mono mt-0.5 truncate" style={{ color: t.textSec }}>{c.schedule}</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0"
              style={{ background: c.accentBg, color: c.accentFg }}>
              {c.status}
            </span>
          </div>
          <div className="rounded-xl p-8 text-center flex-1 flex flex-col items-center justify-center"
            style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
            <span className="material-symbols-outlined !text-[28px] mb-2.5" style={{ color: t.textSec }}>emoji_events</span>
            <p className="text-sm font-medium" style={{ color: t.textPri }}>{c.emptyTitle}</p>
            <p className="text-xs mt-1 max-w-xs leading-relaxed" style={{ color: t.textSec }}>{c.emptyDesc}</p>
          </div>
        </GlassCard>
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   AI Shuffle Filter Modal
══════════════════════════════════════════════════════════════════ */
const TOPIC_OPTIONS = [
  'Array', 'String', 'Dynamic Programming', 'Tree', 'Graph', 'Linked List',
  'Binary Search', 'Stack', 'Hash Table', 'Two Pointers', 'Greedy',
  'Backtracking', 'Heap', 'Sliding Window', 'Matrix', 'Math',
  'Bit Manipulation', 'Sorting',
];
const DIFF_OPTIONS = ['easy', 'medium', 'hard'];

function ShuffleFilterModal({ isDark, onClose, onShuffle }) {
  const t = useTheme(isDark);
  const [selTopics, setSelTopics] = useState([]);
  const [selDiffs, setSelDiffs] = useState([]);
  const [busy, setBusy] = useState(false);

  const toggle = (setArr, val) =>
    setArr(prev => prev.includes(val) ? prev.filter(x => x !== val) : [...prev, val]);

  const handleShuffle = async () => {
    setBusy(true);
    await onShuffle(selTopics, selDiffs);
    setBusy(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl overflow-hidden"
        style={{ background: t.surfSolid, border: `1px solid ${t.border}` }}
        onClick={e => e.stopPropagation()}>
        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold" style={{ color: t.textPri }}>Shuffle</h3>
            <button type="button" onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-75" style={{ background: t.surfLow, color: t.textSec }}>
              <span className="material-symbols-outlined !text-[16px]">close</span>
            </button>
          </div>

          <div>
            <p className="text-[11px] font-medium mb-2 uppercase tracking-wider" style={{ color: t.textSec }}>Topics</p>
            <div className="flex flex-wrap gap-1.5">
              {TOPIC_OPTIONS.map(top => {
                const active = selTopics.includes(top);
                return (
                  <button key={top} type="button" onClick={() => toggle(setSelTopics, top)}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer"
                    style={active
                      ? { background: t.btnBg, color: t.btnFg }
                      : { background: t.surfLow, color: t.textSec, border: `1px solid ${t.border}` }}>
                    {top}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium mb-2 uppercase tracking-wider" style={{ color: t.textSec }}>Difficulty</p>
            <div className="flex gap-2">
              {DIFF_OPTIONS.map(d => {
                const active = selDiffs.includes(d);
                return (
                  <button key={d} type="button" onClick={() => toggle(setSelDiffs, d)}
                    className="flex-1 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer"
                    style={active
                      ? { background: t.btnBg, color: t.btnFg }
                      : { background: t.surfLow, color: t.textSec, border: `1px solid ${t.border}` }}>
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={handleShuffle} disabled={busy}
            className="w-full h-10 rounded-lg text-xs font-semibold disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            style={{ background: t.btnBg, color: t.btnFg }}>
            {busy && <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />}
            <span>{selTopics.length === 0 && selDiffs.length === 0 ? 'Shuffle' : 'Apply'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Invite Friends Modal
══════════════════════════════════════════════════════════════════ */
function InviteFriendsModal({ isDark, partyCode, onClose, onInvite }) {
  const t = useTheme(isDark);
  const [friends, setFriends] = useState([]);
  const [sending, setSending] = useState(null);
  const [sent, setSent] = useState(new Set());
  const shareUrl = `${window.location.origin}/challenges?join=${partyCode}`;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.get('/friends/list/').then(d => {
      const list = Array.isArray(d) ? d : (d?.results ?? []);
      setFriends(list.map(f => f.friend).filter(Boolean));
    }).catch(() => { });
  }, []);

  const copyLink = () => {
    navigator.clipboard.writeText(shareUrl).catch(() => { });
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const invite = async (friendId) => {
    setSending(friendId);
    await onInvite(friendId);
    setSent(prev => new Set([...prev, friendId]));
    setSending(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl overflow-hidden"
        style={{ background: t.surfSolid, border: `1px solid ${t.border}` }}
        onClick={e => e.stopPropagation()}>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold" style={{ color: t.textPri }}>Invite</h3>
            <button type="button" onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-75" style={{ background: t.surfLow, color: t.textSec }}>
              <span className="material-symbols-outlined !text-[16px]">close</span>
            </button>
          </div>

          <button type="button" onClick={copyLink}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg cursor-pointer hover:opacity-85"
            style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
            <span className="text-xs font-mono truncate" style={{ color: t.textSec }}>{shareUrl}</span>
            <span className="material-symbols-outlined !text-[16px] shrink-0" style={{ color: copied ? '#5FA885' : t.textPri }}>
              {copied ? 'check' : 'content_copy'}
            </span>
          </button>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {friends.length === 0 && (
              <p className="text-center text-xs py-6" style={{ color: t.textSec }}>No friends yet</p>
            )}
            {friends.map(f => (
              <div key={f.id} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg"
                style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0"
                    style={{ background: isDark ? '#27272A' : '#E4E4E7', color: t.textPri }}>
                    {(f.username || '?')[0].toUpperCase()}
                  </div>
                  <span className="text-xs font-medium truncate" style={{ color: t.textPri }}>{f.username}</span>
                </div>
                <button
                  type="button"
                  disabled={!!sending || sent.has(f.id)}
                  onClick={() => invite(f.id)}
                  className="px-3 py-1 rounded-md text-[11px] font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                  style={sent.has(f.id)
                    ? { background: 'rgba(95,168,133,0.14)', color: isDark ? '#6BBF97' : '#2F855A' }
                    : { background: t.btnBg, color: t.btnFg }}>
                  {sending === f.id ? '...' : sent.has(f.id) ? 'Sent' : 'Invite'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Party Lobby — waiting for host to start
══════════════════════════════════════════════════════════════════ */
function PartyLobby({ party, me, isDark, onStart, onShuffleFilter, onAddQuestion, onRemoveQuestion, onKick, onRename, onUpdateSettings, onInvite, onLeave }) {
  const t = useTheme(isDark);
  const isHost = party.host_username === me;

  const durationInvalid = (party.duration_minutes ?? 0) <= 0;
  const strikesInvalid = Boolean(party.is_ranked) && (party.max_strikes ?? 0) <= 0;
  const questionsInvalid = (party.questions?.length || 0) === 0;

  const cannotStartReason = durationInvalid
    ? 'Duration is 0 min. Set duration > 0 to start.'
    : strikesInvalid
    ? 'Action Required: Allowed strikes is 0. Set strikes > 0 to start.'
    : questionsInvalid
    ? 'Add at least 1 question before starting.'
    : null;
  const canStart = !cannotStartReason;

  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState('url');   // 'url' | 'lc_number' | 'cf_lookup'
  const [addForm, setAddForm] = useState({ title: '', platform: 'leetcode', url: '', slug: '', difficulty: 'medium' });
  const [lcNumber, setLcNumber] = useState('');
  const [lcLookupBusy, setLcLookupBusy] = useState(false);
  const [lcLookupErr, setLcLookupErr] = useState('');
  const [cfQuery, setCfQuery] = useState('');
  const [cfLookupBusy, setCfLookupBusy] = useState(false);
  const [cfLookupErr, setCfLookupErr] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [showShuffle, setShowShuffle] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(party.name);
  const [renameBusy, setRenameBusy] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    setAddBusy(true);
    await onAddQuestion(addForm);
    setAddForm({ title: '', platform: 'leetcode', url: '', slug: '', difficulty: 'medium' });
    setLcNumber('');
    setCfQuery('');
    setAddOpen(false);
    setAddBusy(false);
  };

  const lookupLcNumber = async () => {
    if (!lcNumber.trim()) return;
    setLcLookupBusy(true); setLcLookupErr('');
    try {
      const res = await api.get(`/challenges/leetcode-problem/${lcNumber.trim()}/`);
      setAddForm({ title: res.title, platform: 'leetcode', url: res.url, slug: res.slug, difficulty: res.difficulty });
    } catch (e) {
      setLcLookupErr(e?.detail ?? 'LeetCode problem not found');
    } finally {
      setLcLookupBusy(false);
    }
  };

  const lookupCfProblem = async () => {
    if (!cfQuery.trim()) return;
    setCfLookupBusy(true); setCfLookupErr('');
    try {
      const res = await api.get(`/challenges/codeforces-problem/${cfQuery.trim()}/`);
      setAddForm({ title: res.title, platform: 'codeforces', url: res.url, slug: res.slug, difficulty: res.difficulty });
    } catch (e) {
      setCfLookupErr(e?.detail ?? 'Codeforces problem not found');
    } finally {
      setCfLookupBusy(false);
    }
  };

  const handleRename = async () => {
    setRenameBusy(true);
    await onRename(renameVal);
    setRenaming(false);
    setRenameBusy(false);
  };

  return (
    <div className="space-y-4">
      {/* Header card — strict 8px grid, 4 text sizes (11/12/13/16px) */}
      <GlassCard isDark={isDark} className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-base font-mono font-semibold tracking-widest" style={{ color: t.textPri }}>{party.code}</span>
              <span className="h-6 px-2 inline-flex items-center rounded-md text-[11px] font-medium"
                style={{ background: t.surfLow, color: isDark ? '#6BBF97' : '#2F855A', border: `1px solid ${t.border}` }}>
                WAITING
              </span>
            </div>
            {renaming ? (
              <div className="flex items-center gap-2 mb-2">
                <input value={renameVal} onChange={e => setRenameVal(e.target.value)}
                  className="flex-1 h-8 px-3 rounded-lg text-[13px] outline-none border"
                  style={{ background: t.surfLow, color: t.textPri, borderColor: t.border }}
                  onKeyDown={e => e.key === 'Enter' && handleRename()} autoFocus />
                <button type="button" onClick={handleRename} disabled={renameBusy}
                  className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer active:scale-[0.98] transition-transform"
                  style={{ background: t.btnBg, color: t.btnFg }}>
                  {renameBusy ? '...' : 'Save'}
                </button>
                <button type="button" onClick={() => setRenaming(false)} className="h-8 px-2 text-xs cursor-pointer" style={{ color: t.textSec }}>Cancel</button>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-2">
                <h2 className="text-base font-semibold truncate" style={{ color: t.textPri }}>{party.name}</h2>
                {isHost && (
                  <button type="button" onClick={() => setRenaming(true)} className="opacity-50 hover:opacity-100 transition-opacity cursor-pointer">
                    <span className="material-symbols-outlined !text-[14px]" style={{ color: t.textSec }}>edit</span>
                  </button>
                )}
              </div>
            )}
            <div className="text-xs flex items-center gap-2 flex-wrap" style={{ color: t.textSec }}>
              {party.duration_minutes > 0 ? (
                <span>{party.duration_minutes}m</span>
              ) : (
                <span className="inline-flex items-center gap-2 font-medium" style={{ color: '#D4A85E' }}>
                  <span>0m</span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings && onUpdateSettings({ duration_minutes: 60 })}
                      className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer active:scale-[0.97] transition-transform"
                      style={{ background: t.surfLow, color: t.textPri, border: `1px solid ${t.border}` }}
                    >
                      Set 60m
                    </button>
                  )}
                </span>
              )}
              <span>·</span>
              <span>{party.max_questions} Q</span>
              {party.is_ranked && (
                <>
                  <span>·</span>
                  {party.max_strikes > 0 ? (
                    <span>{party.max_strikes} strikes</span>
                  ) : (
                    <span className="inline-flex items-center gap-2 font-medium" style={{ color: '#D4A85E' }}>
                      <span>0 strikes</span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onUpdateSettings && onUpdateSettings({ max_strikes: 3 })}
                          className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer active:scale-[0.97] transition-transform"
                          style={{ background: t.surfLow, color: t.textPri, border: `1px solid ${t.border}` }}
                        >
                          Set 3
                        </button>
                      )}
                    </span>
                  )}
                </>
              )}
              <span>·</span>
              <span>{party.host_username}</span>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            {onLeave && (
              <button type="button" onClick={onLeave}
                className="h-9 px-4 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all duration-150 active:scale-[0.97] hover:opacity-85"
                style={{ background: t.surfLow, color: '#D97777', border: `1px solid ${t.border}` }}>
                <span className="material-symbols-outlined !text-[16px]">logout</span>
                <span>Leave</span>
              </button>
            )}
            <button type="button" onClick={() => setShowInvite(true)}
              className="h-9 px-4 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer transition-all duration-150 active:scale-[0.97] hover:opacity-85"
              style={{ background: t.surfLow, color: t.textPri, border: `1px solid ${t.border}` }}>
              <span className="material-symbols-outlined !text-[16px]">person_add</span>
              <span>Invite</span>
            </button>
            {isHost && (
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  onClick={onStart}
                  disabled={!canStart}
                  title={cannotStartReason || 'Start'}
                  className="h-9 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  style={{ background: t.btnBg, color: t.btnFg }}>
                  <span className="material-symbols-outlined !text-[16px]">play_arrow</span>
                  <span>Start</span>
                </button>
                {!canStart && (
                  <span className="text-[11px]" style={{ color: '#D4A85E' }}>
                    {durationInvalid ? 'Set duration > 0' : strikesInvalid ? 'Set strikes > 0' : 'Add a question'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Members */}
        <GlassCard isDark={isDark} className="p-6">
          <h3 className="text-[11px] font-medium uppercase tracking-wider mb-4" style={{ color: t.textSec }}>
            Members ({party.members.length})
          </h3>
          <div className="space-y-2">
            {party.members.map(m => (
              <div key={m.id} className="h-12 px-4 rounded-lg flex items-center gap-3 border"
                style={{ background: t.surfLow, borderColor: t.border }}>
                <div className="w-7 h-7 rounded-md flex items-center justify-center font-semibold text-xs shrink-0"
                  style={{ background: isDark ? '#27272A' : '#E4E4E7', color: t.textPri }}>
                  {(m.username || '?')[0].toUpperCase()}
                </div>
                <span className="text-[13px] font-medium flex-1 truncate" style={{ color: t.textPri }}>{m.username}</span>
                {m.is_host && (
                  <span className="text-[11px] px-2 py-0.5 rounded-md font-medium"
                    style={{ background: isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)', color: t.accent }}>
                    HOST
                  </span>
                )}
                {isHost && !m.is_host && (
                  <button type="button" onClick={() => onKick(m.id)}
                    className="opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
                    title="Remove">
                    <span className="material-symbols-outlined !text-[16px]" style={{ color: '#D97777' }}>person_remove</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Questions */}
        <GlassCard isDark={isDark} className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[11px] font-medium uppercase tracking-wider" style={{ color: t.textSec }}>
              Questions ({party.questions.length}/{party.max_questions})
            </h3>
            {isHost && (
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowShuffle(true)}
                  className="h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all duration-150 active:scale-[0.97] hover:opacity-85"
                  style={{ background: t.surfLow, color: t.textPri, border: `1px solid ${t.border}` }}>
                  <span className="material-symbols-outlined !text-[14px]">auto_awesome</span>
                  <span>Shuffle</span>
                </button>
                {party.questions.length < party.max_questions && (
                  <button type="button" onClick={() => setAddOpen(v => !v)}
                    className="h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all duration-150 active:scale-[0.97]"
                    style={{ background: t.btnBg, color: t.btnFg }}>
                    <span className="material-symbols-outlined !text-[14px]">add</span>
                    <span>Add</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Add form */}
          {addOpen && isHost && (
            <form onSubmit={handleAdd} className="mb-4 space-y-2 p-4 rounded-2xl"
              style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
              {/* Mode toggle */}
              <div className="flex gap-1 p-1 rounded-xl mb-1" style={{ background: t.surface }}>
                {[['url', 'By URL'], ['lc_number', 'LeetCode ID / Slug'], ['cf_lookup', 'Codeforces ID']].map(([mode, label]) => (
                  <button key={mode} type="button" onClick={() => setAddMode(mode)}
                    className="flex-1 py-1 rounded-lg text-xs font-bold transition-gpu"
                    style={addMode === mode ? { background: '#7C3AED', color: '#fff' } : { color: t.textSec }}>
                    {label}
                  </button>
                ))}
              </div>

              {addMode === 'lc_number' ? (
                <div>
                  <div className="flex gap-2">
                    <input placeholder="e.g. 128 or longest-consecutive-sequence" value={lcNumber} type="text"
                      onChange={e => { setLcNumber(e.target.value); setLcLookupErr(''); setAddForm(f => ({ ...f, title: '', slug: '', url: '' })); }}
                      className="flex-1 px-3 py-2 rounded-xl text-sm outline-none bg-transparent border"
                      style={{ color: t.textPri, borderColor: t.border }} />
                    <button type="button" onClick={lookupLcNumber} disabled={lcLookupBusy || !lcNumber.trim()}
                      className="px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                      style={{ background: '#7C3AED', color: '#fff' }}>
                      {lcLookupBusy ? '…' : 'Fetch'}
                    </button>
                  </div>
                  {lcLookupErr && <p className="text-xs text-red-400 mt-1">{lcLookupErr}</p>}
                  {addForm.title && addForm.platform === 'leetcode' && (
                    <div className="mt-2 p-2 rounded-xl flex items-center gap-2"
                      style={{ background: 'rgba(167,139,250,0.08)', border: '1px solid rgba(167,139,250,0.2)' }}>
                      <span className="material-symbols-outlined text-sm" style={{ color: '#A78BFA' }}>check_circle</span>
                      <div>
                        <p className="text-xs font-bold" style={{ color: t.textPri }}>{addForm.title}</p>
                        <p className="text-xs" style={{ color: t.textSec }}>LeetCode · {addForm.difficulty} · {addForm.slug}</p>
                      </div>
                    </div>
                  )}
                </div>
              ) : addMode === 'cf_lookup' ? (
                <div>
                  <div className="flex gap-2">
                    <input placeholder="e.g. 158A, 4A, or CF problem URL" value={cfQuery} type="text"
                      onChange={e => { setCfQuery(e.target.value); setCfLookupErr(''); setAddForm(f => ({ ...f, title: '', slug: '', url: '', platform: 'codeforces' })); }}
                      className="flex-1 px-3 py-2 rounded-xl text-sm outline-none bg-transparent border"
                      style={{ color: t.textPri, borderColor: t.border }} />
                    <button type="button" onClick={lookupCfProblem} disabled={cfLookupBusy || !cfQuery.trim()}
                      className="px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                      style={{ background: '#3B82F6', color: '#fff' }}>
                      {cfLookupBusy ? '…' : 'Fetch CF'}
                    </button>
                  </div>
                  {cfLookupErr && <p className="text-xs text-red-400 mt-1">{cfLookupErr}</p>}
                  {addForm.title && addForm.platform === 'codeforces' && (
                    <div className="mt-2 p-2 rounded-xl flex items-center gap-2"
                      style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)' }}>
                      <span className="material-symbols-outlined text-sm" style={{ color: '#3B82F6' }}>check_circle</span>
                      <div>
                        <p className="text-xs font-bold" style={{ color: t.textPri }}>{addForm.title}</p>
                        <p className="text-xs" style={{ color: t.textSec }}>Codeforces · {addForm.difficulty} · {addForm.slug}</p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <input required placeholder="Problem title" value={addForm.title}
                    onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-sm outline-none bg-transparent border"
                    style={{ color: t.textPri, borderColor: t.border }} />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={addForm.platform} onChange={e => setAddForm(f => ({ ...f, platform: e.target.value }))}
                      className="px-3 py-2 rounded-xl text-xs outline-none"
                      style={{ background: t.surface, color: t.textPri, border: `1px solid ${t.border}` }}>
                      <option value="leetcode">LeetCode</option>
                      <option value="codeforces">Codeforces</option>
                    </select>
                    <select value={addForm.difficulty} onChange={e => setAddForm(f => ({ ...f, difficulty: e.target.value }))}
                      className="px-3 py-2 rounded-xl text-xs outline-none"
                      style={{ background: t.surface, color: t.textPri, border: `1px solid ${t.border}` }}>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                  <input required placeholder="Problem URL" value={addForm.url} type="url"
                    onChange={e => {
                      const url = e.target.value;
                      const lcMatch = url.match(/leetcode\.com\/problems\/([^/]+)/);
                      const cfMatch = url.match(/codeforces\.com\/problemset\/problem\/(\d+)\/([A-Z0-9]+)/i);
                      let slug = addForm.slug;
                      if (lcMatch) slug = lcMatch[1];
                      else if (cfMatch) slug = `${cfMatch[1]}-${cfMatch[2]}`;
                      setAddForm(f => ({ ...f, url, slug }));
                    }}
                    className="w-full px-3 py-2 rounded-xl text-sm outline-none bg-transparent border"
                    style={{ color: t.textPri, borderColor: t.border }} />
                  <input required placeholder="Problem slug (auto-filled)" value={addForm.slug}
                    onChange={e => setAddForm(f => ({ ...f, slug: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-sm outline-none bg-transparent border"
                    style={{ color: t.textPri, borderColor: t.border }} />
                </>
              )}

              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={addBusy || !addForm.title}
                  className="flex-1 py-2 rounded-xl text-xs font-bold"
                  style={{ background: '#7C3AED', color: '#fff' }}>
                  {addBusy ? 'Adding…' : 'Add Question'}
                </button>
                <button type="button" onClick={() => setAddOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs"
                  style={{ color: t.textSec }}>Cancel</button>
              </div>
            </form>
          )}

          {party.questions.length === 0 ? (
            <div className="text-center py-8">
              <span className="material-symbols-outlined text-3xl block mb-2" style={{ color: '#A78BFA', opacity: 0.3 }}>quiz</span>
              <p className="text-xs" style={{ color: t.textSec }}>
                {isHost ? 'Use AI Shuffle or add questions manually' : 'Waiting for host to add questions…'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {party.questions.map((q, i) => (
                <div key={q.id} className="flex items-center gap-3 p-3 rounded-2xl"
                  style={{ background: t.surfLow }}>
                  <span className="w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center shrink-0"
                    style={{ background: 'rgba(167,139,250,0.15)', color: '#A78BFA' }}>{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate" style={{ color: t.textPri }}>{q.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <DiffBadge diff={q.difficulty} />
                      <span className="text-xs" style={{ color: t.textSec }}>{q.platform}</span>
                    </div>
                  </div>
                  {isHost && (
                    <button onClick={() => onRemoveQuestion(q.id)}
                      className="shrink-0 opacity-40 hover:opacity-100 transition-opacity">
                      <span className="material-symbols-outlined text-sm" style={{ color: '#D97777' }}>delete</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {showShuffle && (
        <ShuffleFilterModal isDark={isDark} onClose={() => setShowShuffle(false)} onShuffle={onShuffleFilter} />
      )}
      {showInvite && (
        <InviteFriendsModal isDark={isDark} partyCode={party.code} onClose={() => setShowInvite(false)} onInvite={onInvite} />
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Active Party Room
══════════════════════════════════════════════════════════════════ */
function PartyRoom({ party, me, isDark, onCheckCompletion, onEndParty, onForfeit, onDisqualify, onReadmit, timeLeft, isRanked }) {
  const t = useTheme(isDark);

  const isHost = party.host_username === me;
  const myMember = (party.members || []).find(m => m.username === me);
  const myDoneIds = new Set((myMember?.completions ?? []).filter(c => c.verified).map(c => c.question_id));
  const totalQ = party.questions.length;
  const maxStrikes = party.max_strikes || 3;

  // View toggle for host: admin command center vs problem list
  const [hostViewMode, setHostViewMode] = useState(isHost ? 'admin' : 'problems');
  const [competitorTab, setCompetitorTab] = useState('problems'); // 'problems' | 'standings'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'active' | 'out' | 'strikes'
  const [auditLogMember, setAuditLogMember] = useState(null);
  const [disqualifyTarget, setDisqualifyTarget] = useState(null);
  const [disqualifyReason, setDisqualifyReason] = useState('Host moderation: fair-play rule violation');
  const [disqualifyBusy, setDisqualifyBusy] = useState(false);
  const [showEndMenu, setShowEndMenu] = useState(false);
  const endMenuRef = useRef(null);

  const isHostCompeting = isHost && !party.host_spectator && !myMember?.is_spectator;
  const hostCanFinishSelf = isHostCompeting && !myMember?.finished_at && !myMember?.is_disqualified && !myMember?.gave_up;

  useEffect(() => {
    if (!showEndMenu) return;
    const onOutside = (e) => {
      if (endMenuRef.current && !endMenuRef.current.contains(e.target)) {
        setShowEndMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showEndMenu]);

  // All members including spectators for host admin overview
  const memberList = party.all_members && party.all_members.length > 0 ? party.all_members : (party.members || []);
  const competitors = memberList.filter(m => !m.is_spectator && m.username !== party.host_username);

  // Sorted leaderboard: genuine finishers ranked first, active next, DNF/DQ/left ALWAYS at bottom unranked
  const isMemberDnf = (m) => Boolean(m.is_disqualified || m.gave_up || (isRanked && (m.strikes ?? 0) >= maxStrikes));
  const sorted = [...(party.members || [])].sort((a, b) => {
    const aDnf = isMemberDnf(a);
    const bDnf = isMemberDnf(b);
    if (aDnf && !bDnf) return 1;
    if (!aDnf && bDnf) return -1;
    if (b.completed_count !== a.completed_count) return b.completed_count - a.completed_count;
    if (a.finished_at && b.finished_at) return new Date(a.finished_at) - new Date(b.finished_at);
    if (a.finished_at) return -1;
    if (b.finished_at) return 1;
    return 0;
  });
  const readmissionRequests = Array.isArray(party.versus_q_data?.readmission_requests)
    ? party.versus_q_data.readmission_requests
    : [];

  const prevRanksRef = useRef({});
  const [rankAnims, setRankAnims] = useState({});

  useEffect(() => {
    const newAnims = {};
    sorted.forEach((m, i) => {
      const prev = prevRanksRef.current[m.id];
      if (prev !== undefined && prev !== i) {
        newAnims[m.id] = prev > i ? 'up' : 'down';
      }
    });
    setRankAnims(newAnims);
    const ids = Object.keys(newAnims);
    if (ids.length > 0) {
      setTimeout(() => setRankAnims({}), 800);
    }
    prevRanksRef.current = Object.fromEntries(sorted.map((m, i) => [m.id, i]));
  }, [(party.members || []).map(m => m.completed_count).join(',')]);

  const winner = sorted.find(m => m.finished_at && !m.is_disqualified && m.completed_count >= totalQ);

  // Filtered competitors for Host Admin Panel (Comfortably supports 100+ players!)
  const filteredCompetitors = competitors.filter(m => {
    const matchesSearch = m.username.toLowerCase().includes(searchQuery.toLowerCase().trim());
    if (!matchesSearch) return false;
    if (filterTab === 'active') return !m.finished_at && !m.is_disqualified;
    if (filterTab === 'out') return m.is_disqualified || (m.strikes >= maxStrikes);
    if (filterTab === 'strikes') return (m.strikes || 0) > 0;
    if (filterTab === 'finished') return m.completed_count >= totalQ;
    return true;
  });

  // Track active question click
  const handleProblemClick = (q) => {
    if (!party.code) return;
    api.post(`/challenges/party/${party.code}/active-question/`, { slug: q.slug, title: q.title }).catch(() => {});
  };

  const confirmDisqualify = async () => {
    if (!disqualifyTarget || !onDisqualify) return;
    setDisqualifyBusy(true);
    try {
      await onDisqualify(disqualifyTarget.id, disqualifyReason);
      setDisqualifyTarget(null);
    } finally {
      setDisqualifyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Apple-grade Navigation & Status Header */}
      <GlassCard isDark={isDark} className="p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="w-2 h-2 rounded-full" style={{ background: '#5FA885' }} />
              <span className="text-xs px-2 py-0.5 rounded-md font-mono" style={{ background: t.surfLow, color: t.textSec }}>
                ROOM #{party.code}
              </span>
              {isHost && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  Host Administrator
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: t.textPri }}>{party.name}</h2>
          </div>

          <div className="flex items-center gap-3">
            {isHost && (
              <div className="flex p-1 rounded-xl" style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
                <button
                  type="button"
                  onClick={() => setHostViewMode('admin')}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold transition-gpu flex items-center gap-1.5"
                  style={hostViewMode === 'admin' ? { background: '#7C3AED', color: '#fff' } : { color: t.textSec }}
                >
                  <span className="material-symbols-outlined text-sm">shield_person</span>
                  Host Admin Panel
                </button>
                <button
                  type="button"
                  onClick={() => setHostViewMode('problems')}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold transition-gpu flex items-center gap-1.5"
                  style={hostViewMode === 'problems' ? { background: '#7C3AED', color: '#fff' } : { color: t.textSec }}
                >
                  <span className="material-symbols-outlined text-sm">terminal</span>
                  Problems View
                </button>
              </div>
            )}

            <Countdown seconds={timeLeft} isDark={isDark} />

            {isHost ? (
              <div className="relative flex items-center gap-2" ref={endMenuRef}>
                {isHostCompeting && (myMember?.finished_at || myMember?.is_disqualified || myMember?.gave_up) && (
                  <span className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center"
                    style={{
                      background: t.surfLow,
                      color: (myMember?.is_disqualified || myMember?.gave_up) ? '#D97777' : (isDark ? '#6BBF97' : '#2F855A'),
                      border: `1px solid ${t.border}`,
                    }}>
                    {(myMember?.is_disqualified || myMember?.gave_up) ? 'DNF' : 'Finished'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (hostCanFinishSelf) {
                      setShowEndMenu(v => !v);
                    } else if (window.confirm('End challenge for all participants?')) {
                      onEndParty();
                    }
                  }}
                  className="h-9 px-4 rounded-lg text-xs font-semibold transition-all duration-150 active:scale-[0.97] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'rgba(217,119,119,0.12)', color: '#D97777', border: '1px solid rgba(217,119,119,0.28)' }}
                >
                  <span className="material-symbols-outlined !text-[16px]">power_settings_new</span>
                  <span>End</span>
                  {hostCanFinishSelf && (
                    <span className="material-symbols-outlined !text-[16px]">expand_more</span>
                  )}
                </button>
                {showEndMenu && hostCanFinishSelf && (
                  <div
                    className="absolute right-0 top-11 z-40 w-48 p-1.5 rounded-xl border shadow-lg"
                    style={{ background: t.surfSolid, borderColor: t.border }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowEndMenu(false);
                        onForfeit('Host finished early');
                      }}
                      className="w-full h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-2 text-left cursor-pointer hover:opacity-85 transition-opacity"
                      style={{ color: t.textPri, background: 'transparent' }}
                    >
                      <span className="material-symbols-outlined !text-[16px]" style={{ color: t.textSec }}>logout</span>
                      <span>Finish for me</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowEndMenu(false);
                        onEndParty();
                      }}
                      className="w-full h-9 px-3 rounded-lg text-xs font-semibold flex items-center gap-2 text-left cursor-pointer hover:opacity-90 transition-opacity mt-0.5"
                      style={{ color: '#D97777', background: 'rgba(217,119,119,0.10)' }}
                    >
                      <span className="material-symbols-outlined !text-[16px]">power_settings_new</span>
                      <span>End challenge</span>
                    </button>
                  </div>
                )}
              </div>
            ) : !myMember?.finished_at && !myMember?.is_disqualified && !myMember?.gave_up ? (
              <button
                type="button"
                onClick={() => { if (window.confirm('Leave this challenge? You will be marked DNF and need host approval to rejoin.')) onForfeit('Left challenge'); }}
                className="h-9 px-4 rounded-lg text-xs font-semibold transition-all duration-150 active:scale-[0.97] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'rgba(217,119,119,0.12)', color: '#D97777', border: '1px solid rgba(217,119,119,0.28)' }}
              >
                <span className="material-symbols-outlined !text-[16px]">logout</span>
                <span>Leave</span>
              </button>
            ) : (
              <span className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5" style={{ background: t.surfLow, color: '#D97777', border: `1px solid ${t.border}` }}>
                <span>{myMember?.is_disqualified || myMember?.gave_up ? 'DNF' : 'Finished'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Live Match Progress Bar */}
        <div className="mt-5">
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: t.surfLow }}>
            <div
              className="h-full rounded-full transition-gpu duration-1000"
              style={{
                width: `${Math.max(0, (1 - timeLeft / (party.duration_minutes * 60)) * 100)}%`,
                background: 'linear-gradient(90deg, #A78BFA 0%, #9F84F8 34%, #8B5CF6 68%, #7C3AED 100%)',
              }}
            />
          </div>
        </div>
      </GlassCard>

      {/* ─── HOST ADMIN PANEL (MODERATION & READMISSION) ─── */}
      {isHost && hostViewMode === 'admin' ? (
        <div className="space-y-4">
          {readmissionRequests.length > 0 && (
            <GlassCard isDark={isDark} className="p-4 border" style={{ borderColor: 'rgba(212,168,94,0.35)' }}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#D4A85E' }}>
                  Readmission Requests ({readmissionRequests.length})
                </span>
              </div>
              <div className="space-y-2">
                {readmissionRequests.map(req => (
                  <div key={req.user_id} className="px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 border" style={{ background: t.surfLow, borderColor: t.border }}>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold truncate" style={{ color: t.textPri }}>{req.username}</p>
                      <p className="text-[11px] truncate" style={{ color: t.textSec }}>{req.reason || 'Left challenge'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReadmit?.(req.user_id, 'approve')}
                        className="h-7 px-3 rounded-md text-[11px] font-semibold cursor-pointer"
                        style={{ background: t.btnBg, color: t.btnFg }}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onReadmit?.(req.user_id, 'deny')}
                        className="h-7 px-3 rounded-md text-[11px] font-medium cursor-pointer"
                        style={{ background: 'rgba(217,119,119,0.12)', color: '#D97777' }}
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}
          {/* Player Management Roster */}
          <GlassCard isDark={isDark} className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-sm font-semibold tracking-tight" style={{ color: t.textPri }}>
                  Roster ({competitors.length})
                </h3>
              </div>

              {/* Search & Filter */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-2.5 text-sm" style={{ color: t.textSec }}>search</span>
                  <input
                    type="text"
                    placeholder="Search player username..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-xl text-xs outline-none bg-transparent border w-48 sm:w-60"
                    style={{ borderColor: t.border, color: t.textPri }}
                  />
                </div>

                <div className="flex p-1 rounded-xl text-xs" style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
                  {(isRanked ? [
                    ['all', `All (${competitors.length})`],
                    ['active', `Active (${competitors.filter(m => !m.finished_at && !m.is_disqualified).length})`],
                    ['out', `OUT (${competitors.filter(m => m.is_disqualified || m.strikes >= maxStrikes).length})`],
                    ['strikes', `Strikes (${competitors.filter(m => (m.strikes || 0) > 0).length})`],
                  ] : [
                    ['all', `All (${competitors.length})`],
                    ['active', `Active (${competitors.filter(m => !m.finished_at).length})`],
                    ['finished', `Finished (${competitors.filter(m => m.completed_count >= totalQ).length})`],
                  ]).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      onClick={() => setFilterTab(tabKey)}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold transition-gpu cursor-pointer"
                      style={filterTab === tabKey ? { background: '#7C3AED', color: '#fff' } : { color: t.textSec }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Roster Table / List */}
            {filteredCompetitors.length === 0 ? (
              <div className="text-center py-12 rounded-2xl" style={{ background: t.surfLow }}>
                <span className="material-symbols-outlined text-4xl block mb-2" style={{ color: t.textSec, opacity: 0.5 }}>group_off</span>
                <p className="text-sm font-semibold" style={{ color: t.textPri }}>No participants match the selected filter</p>
                <p className="text-xs mt-1" style={{ color: t.textSec }}>Share the room code #{party.code} to let players join.</p>
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: t.border }}>
                {filteredCompetitors.map((m, idx) => {
                  const strikePct = Math.min(100, Math.round(((m.strikes || 0) / maxStrikes) * 100));
                  const isOut = m.is_disqualified || (m.strikes >= maxStrikes);
                  const isFinished = m.completed_count >= totalQ && !isOut;

                  return (
                    <div key={m.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors hover:bg-white/[0.01]">
                      {/* Left: Player Info & Status */}
                      <div className="flex items-center gap-3.5 min-w-[220px]">
                        <span className="text-xs font-mono font-bold w-6 text-center" style={{ color: t.textSec }}>
                          #{idx + 1}
                        </span>
                        <div className="w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden shadow-sm"
                          style={{ background: 'linear-gradient(135deg, #27272A 0%, #1C1C22 52%, #18181B 100%)', color: '#fff' }}>
                          {m.avatar ? (
                            <img src={m.avatar} alt={m.username} className="w-full h-full object-cover" />
                          ) : (
                            m.username[0].toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold truncate" style={{ color: t.textPri }}>{m.username}</p>
                            {isOut ? (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-red-500/10 text-red-400 border border-red-500/20">
                                OUT
                              </span>
                            ) : isFinished ? (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                FINISHED
                              </span>
                            ) : (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                SOLVING
                              </span>
                            )}
                          </div>
                          <p className="text-xs truncate mt-0.5" style={{ color: t.textSec }}>
                            Joined {new Date(m.joined_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>

                      {/* Middle: Active Question & Progress */}
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4 px-2">
                        {/* Currently Working On */}
                        <div className="p-3 rounded-xl" style={{ background: t.surfLow }}>
                          <span className="text-xs font-semibold uppercase tracking-wider block mb-1" style={{ color: t.textSec }}>
                            Active Problem
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-sm text-indigo-400">terminal</span>
                            <p className="text-xs font-bold truncate" style={{ color: t.textPri }}>
                              {m.current_question_title || 'Browsing problem pool…'}
                            </p>
                          </div>
                        </div>

                        {/* Problems Solved Progress */}
                        <div className="p-3 rounded-xl" style={{ background: t.surfLow }}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: t.textSec }}>
                              Solve Progress
                            </span>
                            <span className="text-xs font-bold font-mono" style={{ color: t.textPri }}>
                              {m.completed_count} / {totalQ}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full overflow-hidden bg-black/20">
                            <div
                              className="h-full rounded-full transition-gpu duration-500"
                              style={{
                                width: `${totalQ > 0 ? (m.completed_count / totalQ) * 100 : 0}%`,
                                background: isFinished ? '#5FA885' : '#A78BFA'
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right: Fair-Play Strikes & Moderation Actions (Ranked/Gauntlet only) */}
                      {isRanked ? (
                        <div className="flex items-center gap-4 min-w-[280px] justify-between sm:justify-end">
                          {/* Strike Percentage Bar */}
                          <div className="min-w-[130px]">
                            <div className="flex items-center justify-between text-xs mb-1 font-semibold">
                              <span style={{ color: (m.strikes || 0) > 0 ? '#D97777' : t.textSec }}>
                                {m.strikes || 0} / {maxStrikes} Strikes
                              </span>
                              <span className="font-mono text-xs" style={{ color: strikePct >= 100 ? '#D97777' : strikePct > 0 ? '#D4A85E' : '#5FA885' }}>
                                {strikePct}%
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full overflow-hidden bg-black/20">
                              <div
                                className="h-full rounded-full transition-gpu duration-300"
                                style={{
                                  width: `${strikePct}%`,
                                  background: strikePct >= 100 ? '#D97777' : strikePct >= 50 ? '#D4A85E' : '#5FA885',
                                }}
                              />
                            </div>
                          </div>

                          {/* Audit Log Button */}
                          <button
                            type="button"
                            onClick={() => setAuditLogMember(m)}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-gpu hover:opacity-80 flex items-center gap-1 cursor-pointer"
                            style={{ background: t.surfLow, border: `1px solid ${t.border}`, color: t.textPri }}
                            title="View strike violation audit log"
                          >
                            <span className="material-symbols-outlined text-xs">history</span>
                            <span>Logs ({m.strike_logs?.length || m.strikes || 0})</span>
                          </button>

                          {/* Disqualify / Make OUT button */}
                          {isOut ? (
                            <div className="px-3 py-1.5 rounded-xl text-xs font-bold text-red-400 bg-red-500/10 border border-red-500/20 text-center">
                              OUT
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDisqualifyTarget(m)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-gpu flex items-center gap-1 text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 cursor-pointer"
                              title="Make this player OUT immediately"
                            >
                              <span className="material-symbols-outlined text-sm">gavel</span>
                              Make OUT
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 min-w-[120px] justify-end">
                          {isFinished ? (
                            <span className="text-xs font-bold text-emerald-400 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                              Completed All
                            </span>
                          ) : (
                            <span className="text-xs font-semibold px-3 py-1.5 rounded-xl" style={{ background: t.surfLow, color: t.textSec }}>
                              Solving
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>
        </div>
      ) : (
        /* ─── COMPETITOR VIEW & PROBLEMS LIST (FULL-WIDTH, NATURAL TYPOGRAPHY) ─── */
        <div className="space-y-6">
          {/* View Switcher Tabs: Problem Set vs Live Standings */}
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b"
            style={{ borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }}
          >
            <div className="flex p-1 rounded-2xl w-fit" style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
              <button
                type="button"
                onClick={() => setCompetitorTab('problems')}
                className="px-4 py-2 rounded-xl text-xs font-semibold transition-gpu flex items-center gap-2 cursor-pointer"
                style={competitorTab === 'problems' ? { background: '#7C3AED', color: '#fff' } : { color: t.textSec }}
              >
                <span className="material-symbols-outlined text-sm">code</span>
                <span>Problem Set ({party.questions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCompetitorTab('standings')}
                className="px-4 py-2 rounded-xl text-xs font-semibold transition-gpu flex items-center gap-2 cursor-pointer"
                style={competitorTab === 'standings' ? { background: '#7C3AED', color: '#fff' } : { color: t.textSec }}
              >
                <span className="material-symbols-outlined text-sm">leaderboard</span>
                <span>Live Standings ({sorted.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs" style={{ color: t.textSec }}>
              <span className="material-symbols-outlined text-xs">info</span>
              <span>
                {competitorTab === 'problems'
                  ? `${myDoneIds.size} of ${party.questions.length} problems solved`
                  : 'Rankings update automatically in real-time'}
              </span>
            </div>
          </div>

          {competitorTab === 'problems' ? (
            /* Full-width Problem List with Extended Horizontal Card */
            <div className="space-y-3">
              {party.questions.map((q, i) => {
                const done = myDoneIds.has(q.id);
                return (
                  <GlassCard
                    key={q.id}
                    isDark={isDark}
                    className="p-4 sm:px-6 sm:py-4.5 transition-gpu rounded-2xl border"
                    style={{
                      opacity: done ? 0.8 : 1,
                      borderColor: done ? 'rgba(34,197,94,0.3)' : t.border,
                      background: done
                        ? (isDark ? 'rgba(34,197,94,0.04)' : 'rgba(34,197,94,0.025)')
                        : t.surface,
                    }}
                    onClick={() => handleProblemClick(q)}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {/* Left: Number, Title, Difficulty, Platform */}
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-mono font-semibold"
                          style={{
                            background: done ? 'rgba(34,197,94,0.15)' : t.surfLow,
                            color: done ? '#5FA885' : t.textSec,
                            border: `1px solid ${done ? 'rgba(34,197,94,0.3)' : t.border}`,
                          }}
                        >
                          {done ? <span className="material-symbols-outlined text-sm">check</span> : i + 1}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-sm font-semibold tracking-tight" style={{ color: t.textPri }}>
                              {q.title}
                            </span>
                            <DiffBadge diff={q.difficulty} />
                            <span
                              className="text-xs font-medium px-2 py-0.5 rounded-md"
                              style={{
                                background: q.platform === 'leetcode' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                                color: q.platform === 'leetcode' ? '#D4A85E' : '#3B82F6',
                                border: `1px solid ${q.platform === 'leetcode' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(59, 130, 246, 0.2)'}`,
                              }}
                            >
                              {q.platform === 'leetcode' ? 'LeetCode' : 'Codeforces'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                        {done ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                            <span className="material-symbols-outlined text-sm">task_alt</span>
                            Solved
                          </span>
                        ) : myMember?.finished_at ? (
                          <span className="text-xs font-medium text-red-400 px-3 py-1.5">
                            Match Ended
                          </span>
                        ) : (
                          <>
                            <a
                              href={q.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleProblemClick(q)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-gpu hover:opacity-90 shadow-sm"
                              style={{ background: '#7C3AED', color: '#fff' }}
                            >
                              <span>Solve Problem</span>
                              <span className="material-symbols-outlined text-xs">arrow_outward</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => { handleProblemClick(q); onCheckCompletion(q.id); }}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-gpu hover:bg-emerald-500/10 hover:text-emerald-400 cursor-pointer"
                              style={{ background: t.surfLow, color: t.textPri, border: `1px solid ${t.border}` }}
                            >
                              <span className="material-symbols-outlined text-xs text-emerald-400">task_alt</span>
                              <span>Verify Solve</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          ) : (
            /* Full-width Live Standings Leaderboard */
            <div className="space-y-4">
              {winner && (
                <GlassCard
                  isDark={isDark}
                  className="p-5 text-center rounded-2xl border"
                  style={{ background: 'rgba(250,204,21,0.06)', borderColor: 'rgba(250,204,21,0.25)' }}
                >
                  <div className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: '#EAB308' }}>
                    <span className="material-symbols-outlined text-xl">workspace_premium</span>
                    <span>{winner.username} has solved all problems first!</span>
                  </div>
                </GlassCard>
              )}

              <div className="space-y-2.5">
                {(() => {
                  let liveRank = 0;
                  return sorted.map((m) => {
                    const anim = rankAnims[m.id];
                    const isDnf = isMemberDnf(m);
                    if (!isDnf) liveRank += 1;
                    const rankNum = liveRank;

                    return (
                      <GlassCard
                        key={m.id}
                        isDark={isDark}
                        className="p-4 rounded-xl border transition-gpu"
                        style={{
                          transition: 'transform 0.5s cubic-bezier(0.34,1.56,0.64,1)',
                          transform: anim === 'up' ? 'translateY(-3px)' : anim === 'down' ? 'translateY(3px)' : 'none',
                          borderColor: anim === 'up' ? 'rgba(34,197,94,0.4)' : t.border,
                          opacity: isDnf ? 0.65 : 1,
                        }}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="text-xs font-mono font-semibold w-10 text-center shrink-0 px-1.5 py-0.5 rounded-md"
                              style={{
                                color: isDnf ? '#D97777' : rankNum === 1 ? '#D4A85E' : t.textPri,
                                background: isDnf ? 'rgba(217,119,119,0.10)' : t.surfLow,
                              }}
                            >
                              {isDnf ? 'DNF' : `#${rankNum}`}
                            </span>

                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 overflow-hidden"
                              style={{ background: isDark ? '#27272A' : '#E4E4E7', color: t.textPri }}
                            >
                              {m.avatar ? <img src={m.avatar} alt={m.username} className="w-full h-full object-cover" /> : (m.username || '?')[0].toUpperCase()}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-[13px] font-semibold truncate" style={{ color: t.textPri }}>
                                  {m.username}{m.username === me ? ' (you)' : ''}
                                </p>
                                {isDnf && (
                                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded" style={{ background: 'rgba(217,119,119,0.10)', color: '#D97777' }}>
                                    {m.is_disqualified ? 'OUT' : 'DNF'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs" style={{ color: t.textSec }}>
                                {m.completed_count}/{totalQ}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 sm:w-56">
                            <div className="flex-1">
                              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: t.surfLow }}>
                                <div
                                  className="h-full rounded-full transition-gpu duration-700"
                                  style={{
                                    width: `${totalQ > 0 ? (m.completed_count / totalQ) * 100 : 0}%`,
                                    background: isDnf ? '#71717A' : t.accent,
                                  }}
                                />
                              </div>
                            </div>

                            {isRanked && (m.strikes ?? 0) > 0 && (
                              <span
                                className="text-[11px] font-mono font-medium px-1.5 py-0.5 rounded"
                                style={{ background: 'rgba(217,119,119,0.1)', color: '#D97777' }}
                              >
                                {m.strikes}
                              </span>
                            )}

                            {m.finished_at && !isDnf && (
                              <span className="material-symbols-outlined !text-[16px]" style={{ color: '#5FA885' }}>check_circle</span>
                            )}
                          </div>
                        </div>
                      </GlassCard>
                    );
                  });
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL: Strike Log ─── */}
      {auditLogMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setAuditLogMember(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5 space-y-4"
            style={{ background: t.surfSolid, border: `1px solid ${t.border}` }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: t.border }}>
              <div>
                <h4 className="text-sm font-semibold" style={{ color: t.textPri }}>
                  @{auditLogMember.username} · {auditLogMember.strikes || 0}/{maxStrikes} strikes
                </h4>
              </div>
              <button type="button" onClick={() => setAuditLogMember(null)} className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-75" style={{ background: t.surfLow, color: t.textSec }}>
                <span className="material-symbols-outlined !text-[16px]">close</span>
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {(!auditLogMember.strike_logs || auditLogMember.strike_logs.length === 0) ? (
                <p className="py-4 text-center text-xs" style={{ color: t.textSec }}>
                  {(auditLogMember.strikes || 0) === 0 ? 'No strikes' : `${auditLogMember.strikes} strike(s)`}
                </p>
              ) : (
                auditLogMember.strike_logs.map((log, i) => {
                  const reasonStr = String(log.reason || '');
                  const isFlag = reasonStr.startsWith('Flag:');
                  const isNote = reasonStr.startsWith('Note:');
                  const badgeColor = isFlag ? '#D4A85E' : isNote ? t.textSec : '#D97777';
                  const badgeLabel = isFlag ? 'FLAG' : isNote ? 'NOTE' : `#${log.strike_number || i + 1}`;
                  return (
                    <div key={log.id || i} className="px-3 py-2.5 rounded-lg flex items-start gap-2.5" style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
                      <span className="text-[11px] font-mono font-semibold shrink-0" style={{ color: badgeColor }}>
                        {badgeLabel}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium" style={{ color: t.textPri }}>{reasonStr}</p>
                        <p className="text-[11px] mt-0.5 font-mono" style={{ color: t.textSec }}>
                          {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => setAuditLogMember(null)}
              className="w-full h-9 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: t.btnBg, color: t.btnFg }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ─── MODAL: Disqualify Confirmation ─── */}
      {disqualifyTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setDisqualifyTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-5 space-y-4"
            style={{ background: t.surfSolid, border: `1px solid ${t.border}` }}
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-sm font-semibold" style={{ color: t.textPri }}>
              Disqualify @{disqualifyTarget.username}?
            </h4>

            <div>
              <label className="text-[11px] font-medium uppercase tracking-wider block mb-1.5" style={{ color: t.textSec }}>
                Reason
              </label>
              <input
                type="text"
                value={disqualifyReason}
                onChange={e => setDisqualifyReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs outline-none border"
                style={{ background: t.surfLow, borderColor: t.border, color: t.textPri }}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDisqualifyTarget(null)}
                className="flex-1 h-9 rounded-lg text-xs font-medium cursor-pointer"
                style={{ background: t.surfLow, color: t.textPri, border: `1px solid ${t.border}` }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDisqualify}
                disabled={disqualifyBusy}
                className="flex-1 h-9 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{ background: '#B83232' }}
              >
                {disqualifyBusy ? '...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Friends Code Party Tab
══════════════════════════════════════════════════════════════════ */
const PARTY_SESSION_KEY = 'algomind_party_session';

function PartyTab({ isDark, isRankedView = false, onActiveMatchChange, initialJoinedParty = null }) {
  const t = useTheme(isDark);
  const { user } = useAuth();

  // Restore party state from sessionStorage so page navigation doesn't kill the session
  const [view, setView] = useState(() => {
    if (initialJoinedParty?.code) return initialJoinedParty.status === 'active' ? 'room' : 'lobby';
    try { return JSON.parse(sessionStorage.getItem(PARTY_SESSION_KEY) || '{}').view ?? 'home'; } catch { return 'home'; }
  });
  const [party, setParty] = useState(() => {
    if (initialJoinedParty?.code) return initialJoinedParty;
    try { return JSON.parse(sessionStorage.getItem(PARTY_SESSION_KEY) || '{}').party ?? null; } catch { return null; }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [timeLeft, setTimeLeft] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(PARTY_SESSION_KEY) || '{}').timeLeft ?? 0; } catch { return 0; }
  });
  // Track whether the current active party is a ranked party (extension required)
  const [isRanked, setIsRanked] = useState(false);
  // isRankedFlow: true if this tab is the Ranked tab OR if host explicitly chose ranked
  const [isRankedFlow, setIsRankedFlow] = useState(isRankedView);

  // partyCode MUST be derived before any hooks that use it
  const partyCode = party?.code;
  const pollRef = useRef(null);

  // Notify parent when inside ANY challenge view (lobby/room) so top bar, sidebar, and tab switcher hide
  useEffect(() => {
    const inside = (view === 'lobby' || view === 'room') && Boolean(partyCode);
    if (inside) {
      onActiveMatchChange?.({
        mode: isRankedView ? 'The Gauntlet' : 'Playground',
        code: partyCode,
      });
    } else {
      onActiveMatchChange?.(null);
    }
  }, [view, partyCode, isRankedView, onActiveMatchChange]);

  // Auto-set isRanked when entering the Ranked tab
  useEffect(() => {
    if (isRankedView) setIsRankedFlow(true);
  }, [isRankedView]);

  // Extension detection — used to guard ranked start
  const { extensionInstalled, extensionInvalidated } = useAlgoMindExtension();

  // Backend pulse — send every 5s during a ranked room; auto-forfeit on miss
  useExtensionPulse(
    partyCode,
    isRanked && view === 'room',
    (reason) => handleForfeit(reason), // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Persist view + party + timeLeft to sessionStorage whenever they change
  useEffect(() => {
    if (view === 'home') { sessionStorage.removeItem(PARTY_SESSION_KEY); return; }
    try {
      sessionStorage.setItem(PARTY_SESSION_KEY, JSON.stringify({ view, party, timeLeft }));
    } catch { /* quota error — ignore */ }
  }, [view, party, timeLeft]);

  const refreshParty = useCallback(async () => {
    if (!partyCode) return;
    try {
      const p = await api.get(`/challenges/party/${partyCode}/`, { noCache: true });
      setParty(p);
      setTimeLeft(p.time_remaining ?? 0);
      if (p.status === 'active' && view !== 'room') setView('room');
      if (p.status === 'finished' && view !== 'finished') setView('finished');
    } catch { /* ignore */ }
  }, [partyCode, view]);

  // Poll every 1.5 s while in lobby or room for crisp real-time sync
  useEffect(() => {
    if ((view === 'lobby' || view === 'room') && partyCode) {
      refreshParty();
      pollRef.current = setInterval(() => {
        if (document.visibilityState === 'visible') refreshParty();
      }, 1500);
    }
    return () => clearInterval(pollRef.current);
  }, [view, partyCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Local countdown tick
  useEffect(() => {
    if (view !== 'room') return;
    const tick = setInterval(() => setTimeLeft(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(tick);
  }, [view]);

  // Sync when joining directly from a notification click
  useEffect(() => {
    if (initialJoinedParty?.code) {
      setParty(initialJoinedParty);
      setTimeLeft(initialJoinedParty.time_remaining ?? 0);
      setView(initialJoinedParty.status === 'active' ? 'room' : 'lobby');
      if (initialJoinedParty.is_ranked) {
        setIsRanked(true);
        setIsRankedFlow(true);
      }
    }
  }, [initialJoinedParty?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-join from URL ?join=CODE if user lands here directly without state
  useEffect(() => {
    if (initialJoinedParty?.code) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code) setJoinCode(code.toUpperCase());
  }, [initialJoinedParty?.code]);

  const me = user?.username ?? '';

  // ── Handlers ────────────────────────────────────────────────────

  const handleCreate = async (opts) => {
    setBusy(true); setError('');
    try {
      const p = await api.post('/challenges/party/create/', opts);
      setParty(p); setView('lobby'); setCreateOpen(false);
      // If user clicked "Host Ranked Party", mark the session as ranked
      if (isRankedFlow) setIsRanked(true);
    } catch (e) { setError(e?.detail ?? 'Failed to create party.'); }
    finally { setBusy(false); }
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setBusy(true); setError('');
    try {
      const p = await api.post(`/challenges/party/${joinCode.trim().toUpperCase()}/join/`, {});
      setParty(p);
      // FIX: if joining a ranked party, set isRanked so extension monitoring activates
      if (p.is_ranked) {
        setIsRanked(true);
        setIsRankedFlow(true);
        // Block join if extension not installed
        if (!extensionInstalled) {
          setError('This is The Gauntlet. Install the AlgoMind Fair Play extension to join.');
          setBusy(false);
          return;
        }
      }
      setView(p.status === 'active' ? 'room' : 'lobby');
    } catch (e) { setError(e?.detail ?? 'Party not found.'); }
    finally { setBusy(false); }
  };

  const handleStart = async (ranked = false) => {
    // Hard block — ranked challenge MUST have extension
    if (ranked && !extensionInstalled) {
      setError('Install the AlgoMind Fair Play extension before starting The Gauntlet.');
      return;
    }
    try {
      const p = await api.post(`/challenges/party/${partyCode}/start/`, {});
      setParty(p); setTimeLeft(p.time_remaining ?? 0); setView('room');
      if (ranked || p.is_ranked) {
        setIsRanked(true);
        // Pass max_strikes from party config so extension uses the host-set value
        dispatchChallengeStart(partyCode, p.max_strikes ?? 3);
      }
    } catch (e) { setError(e?.detail ?? 'Failed to start.'); }
  };

  // FIX: When entering the room view, sync isRanked from the party data
  useEffect(() => {
    if (view === 'room' && party?.is_ranked) {
      setIsRanked(true);
      // If extension is installed and party is ranked, start monitoring (handles page refresh case)
      if (extensionInstalled) {
        dispatchChallengeStart(partyCode, party.max_strikes ?? 3);
      }
    }
  }, [view, party?.is_ranked]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleShuffleFilter = async (topics, difficulties) => {
    try {
      const p = await api.post(`/challenges/party/${partyCode}/questions/shuffle-filter/`, { topics, difficulties });
      setParty(p);
    } catch (e) { setError(e?.detail ?? 'Shuffle failed.'); }
  };

  const handleAddQuestion = async (form) => {
    // 0ms optimistic insert so adding feels instantaneous
    const tempId = `tmp-${Date.now()}`;
    const optimisticQ = {
      id: tempId,
      title: form.title,
      platform: form.platform || 'leetcode',
      url: form.url,
      slug: form.slug,
      difficulty: form.difficulty || 'medium',
      order: (party?.questions?.length || 0),
    };
    setParty(prev => prev ? ({ ...prev, questions: [...(prev.questions || []), optimisticQ] }) : prev);
    try {
      const newQ = await api.post(`/challenges/party/${partyCode}/questions/add/`, form);
      if (newQ && newQ.id) {
        setParty(prev => prev ? ({
          ...prev,
          questions: (prev.questions || []).map(q => (q.id === tempId ? newQ : q)),
        }) : prev);
      } else {
        await refreshParty();
      }
    } catch (e) {
      setParty(prev => prev ? ({ ...prev, questions: (prev.questions || []).filter(q => q.id !== tempId) }) : prev);
      setError(e?.detail ?? 'Failed to add question.');
    }
  };

  const handleRemoveQuestion = async (qid) => {
    // 0ms optimistic removal with rollback on error
    const snapshot = party?.questions || [];
    setParty(prev => prev ? ({
      ...prev,
      questions: (prev.questions || []).filter(q => q.id !== qid)
    }) : prev);
    if (String(qid).startsWith('tmp-')) return;
    try {
      await api.delete(`/challenges/party/${partyCode}/questions/${qid}/remove/`);
    } catch (e) {
      setParty(prev => prev ? ({ ...prev, questions: snapshot }) : prev);
      setError(e?.detail ?? 'Failed to remove question.');
    }
  };

  const handleKick = async (memberId) => {
    const snapshot = party?.members || [];
    setParty(prev => prev ? ({ ...prev, members: (prev.members || []).filter(m => m.id !== memberId) }) : prev);
    try {
      await api.delete(`/challenges/party/${partyCode}/kick/${memberId}/`);
    } catch (e) {
      setParty(prev => prev ? ({ ...prev, members: snapshot }) : prev);
      setError(e?.detail ?? 'Remove failed.');
    }
  };

  const handleRename = async (name) => {
    const prevName = party?.name;
    setParty(prev => prev ? ({ ...prev, name }) : prev);
    try {
      const p = await api.patch(`/challenges/party/${partyCode}/rename/`, { name });
      setParty(p);
    } catch (e) {
      setParty(prev => prev ? ({ ...prev, name: prevName }) : prev);
      setError(e?.detail ?? 'Rename failed.');
    }
  };

  const handleUpdateSettings = async (settings) => {
    const prevParty = party;
    setParty(prev => prev ? ({ ...prev, ...settings }) : prev);
    try {
      const p = await api.patch(`/challenges/party/${partyCode}/rename/`, settings);
      setParty(p);
    } catch (e) {
      setParty(prevParty);
      setError(e?.detail ?? 'Settings update failed.');
    }
  };

  const handleInvite = async (receiverId) => {
    try { await api.post(`/challenges/party/${partyCode}/invite/`, { receiver_id: receiverId }); }
    catch (e) { setError(e?.detail ?? 'Invite failed.'); }
  };

  const handleCheckCompletion = async (qid) => {
    try {
      const q = party?.questions?.find(item => item.id === qid);
      const telemetry = q?.slug ? await requestChallengeTelemetry(q.slug) : null;
      const res = await api.post(`/challenges/party/${partyCode}/questions/${qid}/check/`, { telemetry });
      if (res.verified) { await refreshParty(); }
      else {
        setError('Not verified yet — submit Accepted on ' + (q?.platform ?? 'the platform') + '.');
        setTimeout(() => setError(''), 5000);
      }
    } catch (e) { setError(e?.detail ?? 'Verification failed.'); }
  };

  const handleEndParty = async () => {
    try {
      const p = await api.post(`/challenges/party/${partyCode}/end/`, {});
      dispatchChallengeEnd(); // Stop extension monitoring
      setParty(p); setView('finished');
    } catch (e) { setError(e?.detail ?? 'Failed to end party.'); }
  };

  const handleForfeit = async (reason = 'Manual forfeit') => {
    try {
      await api.post(`/challenges/party/${partyCode}/forfeit/`, { reason });
      dispatchChallengeEnd(); // Stop extension monitoring
      await refreshParty();
    } catch (e) { setError(e?.detail ?? 'Forfeit failed.'); }
  };

  const handleDisqualify = async (memberId, reason = 'Disqualified by host') => {
    try {
      const res = await api.post(`/challenges/party/${partyCode}/disqualify/`, { member_id: memberId, reason });
      if (res?.party) setParty(res.party);
      else await refreshParty();
    } catch (e) {
      setError(e?.detail ?? 'Disqualification failed.');
      setTimeout(() => setError(''), 4000);
    }
  };

  const handleReadmit = async (userId, action = 'approve') => {
    try {
      const res = await api.post(`/challenges/party/${partyCode}/readmit/`, { user_id: userId, action });
      if (res?.party) setParty(res.party);
      else await refreshParty();
    } catch (e) {
      setError(e?.detail ?? 'Readmission action failed.');
      setTimeout(() => setError(''), 4000);
    }
  };

  // ── Extension auto-forfeit listener ─────────────────────────────────
  // When the extension sends ALGOMIND_TRIGGER_FORFEIT (3 strikes reached),
  // automatically call the backend forfeit API without user confirmation.
  useEffect(() => {
    if (view !== 'room' || !partyCode) return;
    const cleanup = listenToExtension(async (msg) => {
      if (msg.type === 'ALGOMIND_VIOLATION') {
        // Report to backend so strike count is persisted and visible to all
        if (isRanked) {
          const res = await reportStrikeToBackend(partyCode, msg.reason);
          if (res?.party) setParty(res.party);
          if (res?.forfeited) {
            setError(`⚠️ Auto-forfeited: ${msg.reason}`);
            dispatchChallengeEnd();
            await refreshParty();
          }
        }
      }
      if (msg.type === 'ALGOMIND_TRIGGER_FORFEIT') {
        setError(`⚠️ Auto-forfeited: ${msg.reason}`);
        handleForfeit(msg.reason);
      }
    });
    return cleanup;
  }, [view, partyCode, isRanked]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLeave = async () => {
    try { await api.delete(`/challenges/party/${partyCode}/leave/`); } catch { }
    dispatchChallengeEnd(); // Stop extension monitoring on leave
    setParty(null); setView('home'); sessionStorage.removeItem(PARTY_SESSION_KEY);
  };

  const handleDone = () => {
    setParty(null); setView('home'); sessionStorage.removeItem(PARTY_SESSION_KEY);
  };

  // ── Render ──────────────────────────────────────────────────────

  if (view === 'lobby' && party) {
    return (
      <div>
        {error && <div className="mb-4 p-3 rounded-xl text-xs text-center" style={{ background: 'rgba(217,119,119,0.1)', color: '#D97777' }}>{error}</div>}
        <PartyLobby
          party={party} me={me} isDark={isDark}
          onRefresh={refreshParty}
          onStart={() => handleStart(isRanked)}
          onShuffleFilter={handleShuffleFilter}
          onAddQuestion={handleAddQuestion}
          onRemoveQuestion={handleRemoveQuestion}
          onKick={handleKick}
          onRename={handleRename}
          onUpdateSettings={handleUpdateSettings}
          onInvite={handleInvite}
          onLeave={handleLeave}
          isRanked={isRanked}
        />
      </div>
    );
  }

  if (view === 'room' && party) {
    return (
      <div>
        {error && <div className="mb-4 p-3 rounded-xl text-xs text-center" style={{ background: 'rgba(217,119,119,0.1)', color: '#D97777' }}>{error}</div>}
        <PartyRoom
          party={party} me={me} isDark={isDark}
          timeLeft={timeLeft}
          isRanked={isRanked}
          onCheckCompletion={handleCheckCompletion}
          onEndParty={handleEndParty}
          onForfeit={handleForfeit}
          onDisqualify={handleDisqualify}
          onReadmit={handleReadmit}
        />
      </div>
    );
  }

  if (view === 'finished' && party) {
    const totalQ = party.questions.length;
    const isFinishedRanked = (m) => m.completed_count >= totalQ && !m.is_disqualified && !m.gave_up;
    const sorted = [...party.members].sort((a, b) => {
      const aOk = isFinishedRanked(a);
      const bOk = isFinishedRanked(b);
      if (aOk && bOk) return (a.rank ?? 99) - (b.rank ?? 99);
      if (aOk) return -1;
      if (bOk) return 1;
      return b.completed_count - a.completed_count;
    });

    const startedAt = party.started_at ? new Date(party.started_at).getTime() : null;
    const fmtTime = (isoStr) => {
      if (!isoStr || !startedAt) return null;
      const secs = Math.round((new Date(isoStr).getTime() - startedAt) / 1000);
      const m = Math.floor(secs / 60), s = secs % 60;
      return `${m}m ${s}s`;
    };

    let displayRank = 0;
    return (
      <GlassCard isDark={isDark} className="p-6 max-w-lg mx-auto rounded-2xl">
        <div className="text-center mb-6">
          <h2 className="text-base font-semibold tracking-tight" style={{ color: t.textPri }}>{party.name}</h2>
          <p className="text-xs mt-1" style={{ color: t.textSec }}>Results</p>
        </div>

        <div className="space-y-2 mb-6">
          {sorted.map((m) => {
            const completed = isFinishedRanked(m);
            if (completed) displayRank += 1;
            const timeTaken = completed ? fmtTime(m.finished_at) : null;
            const isOut = Boolean(m.is_disqualified || m.gave_up);

            return (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3 rounded-lg border"
                style={{ background: t.surfLow, borderColor: t.border, opacity: completed ? 1 : 0.72 }}>
                <span
                  className="text-xs font-mono font-semibold w-10 text-center shrink-0 py-0.5 rounded"
                  style={completed
                    ? { color: displayRank === 1 ? '#D4A85E' : t.textPri, background: t.surfSolid }
                    : { color: '#D97777', background: 'rgba(217,119,119,0.10)' }}
                >
                  {completed ? `#${displayRank}` : 'DNF'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold truncate" style={{ color: t.textPri }}>
                    {m.username}{m.username === me ? ' (you)' : ''}
                  </p>
                  <p className="text-xs" style={{ color: t.textSec }}>
                    {m.completed_count}/{totalQ}{timeTaken ? ` · ${timeTaken}` : ''}
                    {isOut ? ` · ${m.is_disqualified ? 'OUT' : 'Left'}` : ''}
                  </p>
                </div>
                <span className="text-[11px] font-medium shrink-0 px-2 py-0.5 rounded"
                  style={completed
                    ? { background: 'rgba(95,168,133,0.12)', color: isDark ? '#6BBF97' : '#2F855A' }
                    : { background: 'rgba(217,119,119,0.10)', color: '#D97777' }}>
                  {completed ? 'Finished' : 'DNF'}
                </span>
              </div>
            );
          })}
        </div>

        <button type="button" onClick={handleDone}
          className="w-full h-10 rounded-lg text-xs font-semibold cursor-pointer"
          style={{ background: t.btnBg, color: t.btnFg }}>
          Done
        </button>
      </GlassCard>
    );
  }

  // -- Home view: conditional on isRankedView
  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-xl text-xs text-center" style={{ background: 'rgba(217,119,119,0.1)', color: '#D97777' }}>
          {error}
          <button onClick={() => setError('')} className="ml-2 underline">dismiss</button>
        </div>
      )}

      {isRankedView ? (
        /* RANKED PARTY HOME */
        <>
          {/* Invalidated context banner — shown when extension was toggled OFF/ON */}
          {extensionInvalidated && (
            <div className="p-5 rounded-2xl flex items-center gap-4"
              style={{ background: 'linear-gradient(135deg,rgba(245,158,11,0.12),rgba(217,119,6,0.08))', border: '1px solid rgba(245,158,11,0.4)' }}>
              <div className="w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center"
                style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)' }}>
                <span className="material-symbols-outlined text-2xl" style={{ color: '#D4A85E' }}>sync_problem</span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold mb-0.5" style={{ color: '#D4A85E' }}>Extension Disconnected — Reload Required</p>
                <p className="text-xs mb-2" style={{ color: t.textSec }}>The AlgoMind extension was toggled off/on. The page must reload to reconnect.</p>
                <button
                  onClick={() => window.location.reload()}
                  className="text-xs font-bold px-4 py-1.5 rounded-lg"
                  style={{ background: '#D4A85E', color: '#000' }}
                >Reload Page</button>
              </div>
            </div>
          )}
          {/* Prominent extension install banner */}
          {!extensionInstalled && !extensionInvalidated && (
            <div className="p-5 rounded-2xl flex items-center gap-4"
              style={{ background: 'linear-gradient(135deg,rgba(217,119,119,0.12),rgba(193,18,31,0.08))', border: '1px solid rgba(217,119,119,0.35)' }}>
              <div className="w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center"
                style={{ background: 'rgba(217,119,119,0.15)', border: '1px solid rgba(217,119,119,0.3)' }}>
                <span className="material-symbols-outlined text-2xl" style={{ color: '#D97777' }}>extension_off</span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold mb-0.5" style={{ color: '#D97777' }}>AlgoMind Fair Play Extension Required</p>
                <p className="text-xs" style={{ color: t.textSec }}>Install the extension to host or enter The Gauntlet. It monitors fair play during the challenge.</p>
              </div>
              <a
                id="algomind-extension-install-btn"
                href="https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib"
                target="_blank" rel="noreferrer"
                className="shrink-0 px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition-gpu hover:scale-[1.03]"
                style={{ background: 'linear-gradient(135deg, #7F1D1D 0%, #6B1A1A 52%, #521414 100%)', color: '#fff', boxShadow: '0 8px 20px -6px rgba(217,119,119,0.5)' }}
              >
                <span className="material-symbols-outlined text-base">download</span>
                Install Extension
              </a>
            </div>
          )}

          {/* Ranked Hero */}
          <GlassCard isDark={isDark} className="p-10 text-center relative overflow-hidden"
            style={{ borderColor: 'rgba(217,119,119,0.25)', background: isDark ? 'rgba(217,119,119,0.03)' : 'rgba(217,119,119,0.02)' }}>
            <div className="absolute inset-0 pointer-events-none" style={{
              background: 'radial-gradient(ellipse at 50% -20%, rgba(217,119,119,0.2) 0%, transparent 70%)',
            }} />
            <div className="relative z-10">
              <div className="w-20 h-20 rounded-3xl mx-auto mb-6 flex items-center justify-center"
                style={{
                  background: 'linear-gradient(135deg,rgba(217,119,119,0.2),rgba(193,18,31,0.2))',
                  border: '1px solid rgba(217,119,119,0.3)',
                  boxShadow: '0 0 40px rgba(217,119,119,0.25)'
                }}>
                <span className="material-symbols-outlined text-4xl" style={{ color: '#D97777' }}>swords</span>
              </div>
              <h2 className="text-xl font-bold mb-3" style={{ color: t.textPri }}>The Gauntlet</h2>
              <p className="text-sm max-w-md mx-auto leading-relaxed mb-2" style={{ color: t.textSec }}>
                Enter The Gauntlet. Compete under strict fair-play rules enforced by the AlgoMind extension.
                Tab switching, new windows, restricted pages, and focus loss are all monitored in real-time.
              </p>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-8"
                style={{ background: 'rgba(217,119,119,0.1)', color: '#D97777', border: '1px solid rgba(217,119,119,0.25)' }}>
                <span className="material-symbols-outlined text-sm">gpp_good</span>
                Fair Play Enforced
              </span>
              <div className="flex flex-col sm:flex-row gap-3 justify-center max-w-sm mx-auto">
                <button
                  id="ranked-host-btn"
                  disabled={!extensionInstalled}
                  onClick={() => { setIsRankedFlow(true); setCreateOpen(true); }}
                  className="flex-1 py-3 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-gpu hover:scale-[1.03] disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: 'linear-gradient(135deg, #7F1D1D 0%, #6B1A1A 52%, #521414 100%)', color: '#fff', boxShadow: extensionInstalled ? '0 12px 32px -8px rgba(217,119,119,0.5)' : 'none' }}>
                  <span className="material-symbols-outlined text-lg">swords</span>
                  {extensionInstalled ? 'Host The Gauntlet' : 'Install Extension First'}
                </button>
              </div>
            </div>
          </GlassCard>

          {/* Join ranked */}
          <GlassCard isDark={isDark} className="p-7" style={{ borderColor: 'rgba(217,119,119,0.2)' }}>
            <h3 className="text-base font-bold mb-1" style={{ color: t.textPri }}>Join The Gauntlet</h3>
            <p className="text-xs mb-4" style={{ color: t.textSec }}>Enter the 6-character party code. Extension must be installed to participate.</p>
            <div className="flex gap-2">
              <input
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                maxLength={6}
                className="flex-1 px-4 py-3 rounded-2xl text-center font-mono font-bold text-lg tracking-widest outline-none"
                style={{ background: t.surfLow, color: '#D97777', border: '1px solid rgba(217,119,119,0.3)' }}
                onKeyDown={e => e.key === 'Enter' && handleJoin()}
              />
              <button onClick={handleJoin} disabled={busy || joinCode.length < 6 || !extensionInstalled}
                className="px-6 py-3 rounded-2xl font-bold text-sm disabled:opacity-40 flex items-center gap-2 transition-gpu hover:scale-[1.03]"
                style={{ background: '#D97777', color: '#fff' }}>
                {busy ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : 'Enter'}
              </button>
            </div>
          </GlassCard>

          {/* How Ranked Works */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { icon: 'gpp_good', color: '#D97777', title: 'Extension Enforced', desc: 'Every tab switch, new window, and focus loss is tracked in real-time by the browser extension.' },
              { icon: 'bolt', color: '#D4A85E', title: 'Custom Strikes', desc: 'Host sets how many violations (1-5) are allowed before auto-forfeit. Every strike is notified.' },
              { icon: 'leaderboard', color: '#5FA885', title: 'The Gauntlet Leaderboard', desc: 'Strike counts visible live. Spectator mode lets the host watch without competing.' },
            ].map(({ icon, color, title, desc }) => (
              <GlassCard key={title} isDark={isDark} className="p-6 text-center">
                <div className="w-12 h-12 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                  style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
                  <span className="material-symbols-outlined text-2xl" style={{ color }}>{icon}</span>
                </div>
                <h4 className="font-bold text-sm mb-1" style={{ color: t.textPri }}>{title}</h4>
                <p className="text-xs leading-relaxed" style={{ color: t.textSec }}>{desc}</p>
              </GlassCard>
            ))}
          </div>
        </>
      ) : (
        /* CASUAL PARTY HOME */
        <>
          {/* Casual Hero */}
          <GlassCard isDark={isDark} className="p-10 text-center relative overflow-hidden">
            <div className="absolute inset-0 pointer-events-none" style={{
              background: 'radial-gradient(ellipse at 50% -20%, rgba(167,139,250,0.25) 0%, transparent 70%)',
            }} />
            <div className="relative z-10">
              <div className="w-20 h-20 rounded-3xl mx-auto mb-6 flex items-center justify-center"
                style={{
                  background: 'linear-gradient(135deg,rgba(167,139,250,0.2),rgba(168,85,247,0.2))',
                  border: '1px solid rgba(167,139,250,0.3)',
                  boxShadow: '0 0 40px rgba(167,139,250,0.3)'
                }}>
                <span className="material-symbols-outlined text-4xl" style={{ color: '#A78BFA' }}>sports_esports</span>
              </div>
              <h2 className="text-xl font-bold mb-3" style={{ color: t.textPri }}>Playground</h2>
              <p className="text-sm max-w-md mx-auto leading-relaxed mb-8" style={{ color: t.textSec }}>
                Host a live coding match in the Playground with friends. The host selects or AI-shuffles problems
                from LeetCode &amp; Codeforces — first to finish all wins!
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center max-w-sm mx-auto">
                <button onClick={() => setCreateOpen(true)}
                  className="flex-1 py-3 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-gpu hover:scale-[1.03]"
                  style={{ background: 'linear-gradient(135deg, #27272A 0%, #1C1C22 52%, #18181B 100%)', color: '#fff', boxShadow: '0 12px 32px -8px rgba(167,139,250,0.5)' }}>
                  <span className="material-symbols-outlined text-lg">add_circle</span>
                  Host Playground
                </button>
              </div>
            </div>
          </GlassCard>

          {/* Casual Join */}
          <GlassCard isDark={isDark} className="p-7">
            <h3 className="text-base font-bold mb-1" style={{ color: t.textPri }}>Join Playground</h3>
            <p className="text-xs mb-4" style={{ color: t.textSec }}>Enter the 6-character party code shared by your friend.</p>
            <div className="flex gap-2">
              <input
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                maxLength={6}
                className="flex-1 px-4 py-3 rounded-2xl text-center font-mono font-bold text-lg tracking-widest outline-none"
                style={{ background: t.surfLow, color: '#A78BFA', border: `1px solid ${t.border}` }}
                onKeyDown={e => e.key === 'Enter' && handleJoin()}
              />
              <button onClick={handleJoin} disabled={busy || joinCode.length < 6}
                className="px-6 py-3 rounded-2xl font-bold text-sm disabled:opacity-40 flex items-center gap-2 transition-gpu hover:scale-[1.03]"
                style={{ background: '#7C3AED', color: '#fff' }}>
                {busy ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : 'Join'}
              </button>
            </div>
          </GlassCard>

          {/* How it works */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { icon: 'add_circle', color: '#A78BFA', title: 'Host Creates', desc: 'Set duration, question count, and mode (manual or AI shuffle).' },
              { icon: 'groups', color: '#7C3AED', title: 'Friends Join', desc: 'Share the party code or link. Everyone joins the lobby.' },
              { icon: 'emoji_events', color: '#5FA885', title: 'First Wins!', desc: 'Solve problems on LeetCode/CF. Click "I solved it" to verify. First to clear all wins.' },
            ].map(({ icon, color, title, desc }) => (
              <GlassCard key={title} isDark={isDark} className="p-6 text-center">
                <div className="w-12 h-12 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                  style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
                  <span className="material-symbols-outlined text-2xl" style={{ color }}>{icon}</span>
                </div>
                <h4 className="font-bold text-sm mb-1" style={{ color: t.textPri }}>{title}</h4>
                <p className="text-xs leading-relaxed" style={{ color: t.textSec }}>{desc}</p>
              </GlassCard>
            ))}
          </div>
        </>
      )}

      {/* Create Modal */}
      {createOpen && <CreateModal isDark={isDark} onClose={() => setCreateOpen(false)} onCreate={handleCreate} busy={busy} isRanked={isRankedFlow} />}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════
   Create party modal (Casual + Ranked variants) — Clean Apple Design
═════════════════════════════════════════════════════════════════ */
function CreateModal({ isDark, onClose, onCreate, busy, isRanked: modalIsRanked = false }) {
  const t = useTheme(isDark);
  const [opts, setOpts] = useState({
    name: modalIsRanked ? 'The Gauntlet' : 'Playground',
    duration_minutes: 60,
    max_questions: 4,
    question_mode: 'shuffle',
    is_ranked: modalIsRanked,
    max_strikes: 3,
    host_spectator: true, // Default host as supervisor per user requirement
  });

  const durationInvalid = !Number.isFinite(Number(opts.duration_minutes)) || Number(opts.duration_minutes) < 1 || Number(opts.duration_minutes) > 360;
  const questionsInvalid = !Number.isFinite(Number(opts.max_questions)) || Number(opts.max_questions) < 1 || Number(opts.max_questions) > 50;
  const strikesInvalid = modalIsRanked && (!Number.isFinite(Number(opts.max_strikes)) || Number(opts.max_strikes) < 1 || Number(opts.max_strikes) > 20);
  const canCreate = Boolean(opts.name.trim()) && !durationInvalid && !questionsInvalid && !strikesInvalid;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl overflow-hidden my-8"
        style={{ background: t.surfSolid, border: `1px solid ${t.border}` }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b" style={{ borderColor: t.border }}>
          <h3 className="text-base font-semibold tracking-tight" style={{ color: t.textPri }}>
            {modalIsRanked ? 'Create Gauntlet' : 'Create Playground'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-75"
            style={{ background: t.surfLow, color: t.textSec }}
          >
            <span className="material-symbols-outlined !text-[16px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5 max-h-[75vh] overflow-y-auto">
          <div>
            <label className="text-[11px] font-medium tracking-wider uppercase block mb-1.5" style={{ color: t.textSec }}>
              Title
            </label>
            <input
              type="text"
              value={opts.name}
              onChange={e => setOpts(o => ({ ...o, name: e.target.value }))}
              placeholder="Room name"
              className="w-full px-3 py-2.5 rounded-lg outline-none text-sm font-medium border"
              style={{ background: t.surfLow, color: t.textPri, borderColor: t.border }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-medium tracking-wider uppercase block mb-1.5" style={{ color: t.textSec }}>
                Duration (min)
              </label>
              <input
                type="number"
                min="1"
                max="360"
                step="5"
                value={opts.duration_minutes}
                onChange={e => {
                  const raw = e.target.value;
                  const val = raw === '' ? 0 : parseInt(raw, 10);
                  setOpts(o => ({ ...o, duration_minutes: isNaN(val) ? 0 : Math.max(0, Math.min(360, val)) }));
                }}
                className="w-full px-3 py-2.5 rounded-lg outline-none text-sm font-mono font-semibold border"
                style={{
                  background: t.surfLow,
                  color: t.textPri,
                  borderColor: durationInvalid ? '#D97777' : t.border,
                }}
              />
              {durationInvalid && (
                <p className="text-[11px] mt-1" style={{ color: '#D97777' }}>Min 1m</p>
              )}
              <div className="flex gap-1.5 mt-2 flex-wrap">
                {[30, 45, 60, 90, 120].map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setOpts(o => ({ ...o, duration_minutes: m }))}
                    className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium cursor-pointer"
                    style={opts.duration_minutes === m
                      ? { background: t.btnBg, color: t.btnFg }
                      : { background: t.surfLow, color: t.textSec, border: `1px solid ${t.border}` }}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium tracking-wider uppercase block mb-1.5" style={{ color: t.textSec }}>
                Questions
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={opts.max_questions}
                onChange={e => setOpts(o => ({ ...o, max_questions: Math.max(1, Math.min(50, +e.target.value || 1)) }))}
                className="w-full px-3 py-2.5 rounded-lg outline-none text-sm font-mono font-semibold border"
                style={{ background: t.surfLow, color: t.textPri, borderColor: t.border }}
              />
            </div>
          </div>

          {modalIsRanked && (
            <div>
              <label className="text-[11px] font-medium tracking-wider uppercase block mb-1.5" style={{ color: t.textSec }}>
                Max Strikes
              </label>
              <input
                type="number"
                min="1"
                max="20"
                value={opts.max_strikes}
                onChange={e => {
                  const raw = e.target.value;
                  const val = raw === '' ? 0 : parseInt(raw, 10);
                  setOpts(o => ({ ...o, max_strikes: isNaN(val) ? 0 : Math.max(0, Math.min(20, val)) }));
                }}
                className="w-full px-3 py-2.5 rounded-lg outline-none text-sm font-mono font-semibold border"
                style={{
                  background: t.surfLow,
                  color: t.textPri,
                  borderColor: strikesInvalid ? '#D97777' : t.border,
                }}
              />
              {strikesInvalid && (
                <p className="text-[11px] mt-1" style={{ color: '#D97777' }}>Min 1 strike</p>
              )}
            </div>
          )}

          <div>
            <label className="text-[11px] font-medium tracking-wider uppercase block mb-2" style={{ color: t.textSec }}>
              Host Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { val: true, icon: 'shield_person', label: 'Supervise' },
                { val: false, icon: 'sports_esports', label: 'Compete' },
              ].map(item => {
                const active = opts.host_spectator === item.val;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setOpts(o => ({ ...o, host_spectator: item.val }))}
                    className="h-11 px-3 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium cursor-pointer"
                    style={active
                      ? { background: t.btnBg, color: t.btnFg, borderColor: t.btnBg }
                      : { background: t.surfLow, color: t.textSec, borderColor: t.border }}
                  >
                    <span className="material-symbols-outlined !text-[16px]">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium tracking-wider uppercase block mb-2" style={{ color: t.textSec }}>
              Questions Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { val: 'shuffle', icon: 'auto_awesome', label: 'AI Shuffle' },
                { val: 'manual', icon: 'playlist_add', label: 'Custom' },
              ].map(item => {
                const active = opts.question_mode === item.val;
                return (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setOpts(o => ({ ...o, question_mode: item.val }))}
                    className="h-11 px-3 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium cursor-pointer"
                    style={active
                      ? { background: t.btnBg, color: t.btnFg, borderColor: t.btnBg }
                      : { background: t.surfLow, color: t.textSec, borderColor: t.border }}
                  >
                    <span className="material-symbols-outlined !text-[16px]">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex items-center justify-end gap-2"
          style={{ borderColor: t.border, background: isDark ? '#0E0E10' : '#F4F4F6' }}>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg text-xs font-medium cursor-pointer hover:opacity-75"
            style={{ color: t.textSec }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => canCreate && onCreate(opts)}
            disabled={busy || !canCreate}
            className="h-9 px-5 rounded-lg text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            style={{ background: t.btnBg, color: t.btnFg }}
          >
            {busy && <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />}
            <span>{modalIsRanked ? 'Create Gauntlet' : 'Create Room'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════
   Main Page — Tabs: Playground, The Gauntlet, 1v1 Versus, Contests
═════════════════════════════════════════════════════════════════ */
function ChallengesPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const t = useTheme(isDark);
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState('casual');
  const [activeMatch, setActiveMatch] = useState(null); // { mode, code }
  const [joinedParty, setJoinedParty] = useState(null);
  const handledJoinRef = useRef('');

  // Handle direct challenge join from notification click OR ?join=CODE URL
  useEffect(() => {
    const stateParty = location.state?.joinedParty;
    if (stateParty?.code && handledJoinRef.current !== stateParty.code) {
      handledJoinRef.current = stateParty.code;
      setJoinedParty(stateParty);
      if (stateParty.match_type === 'versus') setTab('versus');
      else if (stateParty.is_ranked) setTab('ranked');
      else setTab('casual');
      navigate('/challenges', { replace: true, state: null });
      return;
    }

    const params = new URLSearchParams(location.search);
    const code = params.get('join')?.trim().toUpperCase();
    const tabParam = params.get('tab');
    if (tabParam && ['casual', 'ranked', 'versus', 'contest'].includes(tabParam)) {
      setTab(tabParam);
    }
    if (!code || handledJoinRef.current === code) return;
    handledJoinRef.current = code;

    api.post(`/challenges/party/${code}/join/`, {})
      .then((p) => {
        if (!p?.code) return;
        setJoinedParty(p);
        if (p.match_type === 'versus') setTab('versus');
        else if (p.is_ranked) setTab('ranked');
        else setTab('casual');
        navigate('/challenges', { replace: true });
      })
      .catch(() => {
        navigate('/challenges', { replace: true });
      });
  }, [location.search, location.state, navigate]);

  const TABS = [
    { id: 'casual',  label: 'Playground',   icon: 'sports_esports' },
    { id: 'ranked',  label: 'The Gauntlet', icon: 'swords' },
    { id: 'versus',  label: '1v1 Versus',   icon: 'bolt' },
    { id: 'contest', label: 'Contests',     icon: 'emoji_events' },
  ];

  const handleTabClick = (tabId) => {
    if (activeMatch && tab !== tabId) {
      alert(`A match is currently in progress (${activeMatch.mode} #${activeMatch.code}). Finish or leave your active room before switching challenge modes.`);
      return;
    }
    setTab(tabId);
  };

  const inChallenge = Boolean(activeMatch);

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme} hideHeader={inChallenge} hideSidebar={inChallenge} noPadding={inChallenge}>
      <div className={`w-full page-enter ${inChallenge ? 'p-4 sm:p-6 min-h-screen' : 'space-y-6 pb-10'}`}>

        {/* Page header & tabs — hidden completely inside any active challenge */}
        {!inChallenge && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-bold font-headline tracking-tight" style={{ color: t.textPri }}>Challenges</h1>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl w-fit flex-wrap"
              style={{ background: t.surfLow, border: `1px solid ${t.border}` }}>
              {TABS.map(tab_ => {
                const active = tab === tab_.id;
                return (
                  <button
                    key={tab_.id}
                    type="button"
                    onClick={() => handleTabClick(tab_.id)}
                    className="flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-medium cursor-pointer transition-all duration-150 active:scale-[0.98]"
                    style={active
                      ? { background: t.btnBg, color: t.btnFg }
                      : { color: t.textSec }}>
                    <span className="material-symbols-outlined !text-[16px]">
                      {tab_.icon}
                    </span>
                    <span>{tab_.label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Tab content */}
        {tab === 'casual'  && <PartyTab isDark={isDark} isRankedView={false} onActiveMatchChange={setActiveMatch} initialJoinedParty={joinedParty && joinedParty.match_type !== 'versus' && !joinedParty.is_ranked ? joinedParty : null} />}
        {tab === 'ranked'  && <PartyTab isDark={isDark} isRankedView={true} onActiveMatchChange={setActiveMatch} initialJoinedParty={joinedParty && joinedParty.match_type !== 'versus' && joinedParty.is_ranked ? joinedParty : null} />}
        {tab === 'versus'  && <VersusTab isDark={isDark} onActiveMatchChange={setActiveMatch} initialJoinedParty={joinedParty && joinedParty.match_type === 'versus' ? joinedParty : null} />}
        {tab === 'contest' && <ContestTab isDark={isDark} />}
      </div>
    </DashboardLayout>
  );
}

export default ChallengesPage;
