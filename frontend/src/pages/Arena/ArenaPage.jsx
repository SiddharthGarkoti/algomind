import { useState, useEffect } from 'react';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import ArenaIDE from '../../components/IDE/ArenaIDE.jsx';
import { ARENA_QUESTIONS } from '../../data/arenaQuestions.js';

const TOPICS = ['All', 'Arrays', 'Strings', 'Stack', 'Linked List', 'DP', 'Binary Search', 'SQL', 'LLD'];
const DIFFS = ['All', 'Easy', 'Medium', 'Hard'];

function getDiffStyle(diff, isDark) {
  if (diff === 'Easy') {
    return {
      color: isDark ? '#6BBF97' : '#2F855A',
      bg: isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)',
      border: isDark ? 'rgba(95,168,133,0.28)' : 'rgba(47,133,90,0.24)',
    };
  }
  if (diff === 'Medium') {
    return {
      color: isDark ? '#D4A85E' : '#A16207',
      bg: isDark ? 'rgba(212,168,94,0.12)' : 'rgba(161,98,7,0.09)',
      border: isDark ? 'rgba(212,168,94,0.28)' : 'rgba(161,98,7,0.24)',
    };
  }
  return {
    color: isDark ? '#D97777' : '#B83232',
    bg: isDark ? 'rgba(217,119,119,0.12)' : 'rgba(184,50,50,0.08)',
    border: isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)',
  };
}

/* Strictly 4 text sizes: 11px, 12px, 13px, 16px · Strict 8px spacing grid */
function ArenaPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const { isAuthenticated, user } = useAuth();
  const [topicFilter, setTopicFilter] = useState('All');
  const [diffFilter, setDiffFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => {
    const savedId = sessionStorage.getItem('algomind_arena_selected_id');
    if (savedId && savedId.startsWith('custom-')) {
      try {
        const customRaw = sessionStorage.getItem('algomind_arena_custom_question');
        if (customRaw) {
          const parsed = JSON.parse(customRaw);
          if (parsed && String(parsed.id) === savedId) return parsed;
        }
      } catch {}
    }
    if (savedId) {
      const q = ARENA_QUESTIONS.find(item => String(item.id) === String(savedId));
      if (q) return q;
    }
    return ARENA_QUESTIONS[0];
  });
  const [showIDE, setShowIDE] = useState(() => {
    return sessionStorage.getItem('algomind_arena_show_ide') === 'true';
  });
  const cacheKey = `algomind_arena_solved_${user?.id || 'guest'}`;
  const [solvedSlugs, setSolvedSlugs] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(`algomind_arena_solved_${user?.id || 'guest'}`) || 'null');
      const localDone = JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]');
      return new Set([...(cached?.slugs || []), ...localDone]);
    } catch {
      return new Set();
    }
  });

  const handleSetShowIDE = (val) => {
    setShowIDE(val);
    sessionStorage.setItem('algomind_arena_show_ide', val ? 'true' : 'false');
  };

  const handleSetSelected = (q) => {
    setSelected(q);
    if (q?.id) {
      if (!String(q.id).startsWith('custom-')) {
        sessionStorage.removeItem('algomind_arena_custom_question');
      }
      sessionStorage.setItem('algomind_arena_selected_id', String(q.id));
    }
  };

  // Load solved slugs from local cache first; refresh once per 10-min TTL
  useEffect(() => {
    const localDone = (() => {
      try { return JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]'); } catch { return []; }
    })();

    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch {}

    if (cached?.slugs) {
      setSolvedSlugs(new Set([...cached.slugs, ...localDone]));
    } else if (localDone.length > 0) {
      setSolvedSlugs(new Set(localDone));
    }

    if (!isAuthenticated) return;

    const TTL_MS = 10 * 60 * 1000;
    const isFresh = cached?.ts && (Date.now() - cached.ts < TTL_MS);
    if (isFresh) return;

    api.get('/analytics/solved-slugs/')
      .then(res => {
        const fetched = Array.isArray(res?.slugs) ? res.slugs : [];
        const merged = [...new Set([...fetched, ...localDone])];
        setSolvedSlugs(new Set(merged));
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ slugs: merged, ts: Date.now() }));
        } catch {}
      })
      .catch(() => {});
  }, [isAuthenticated, cacheKey]);

  // Unified monochrome theme tokens
  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F8F8FA 52%, #F3F3F6 100%)';
  const surfLow = isDark ? '#18181B' : '#F4F4F6';
  const inputBg = isDark ? '#111113' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';
  const btnBorder = isDark ? '1px solid transparent' : `1px solid ${border}`;
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const okBg = isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)';
  const okBorder = isDark ? 'rgba(95,168,133,0.28)' : 'rgba(47,133,90,0.24)';

  const filtered = ARENA_QUESTIONS.filter(q => {
    const matchTopic = topicFilter === 'All' || q.topic === topicFilter;
    const matchDiff = diffFilter === 'All' || q.diff === diffFilter;
    const matchSearch = q.title.toLowerCase().includes(search.toLowerCase());
    return matchTopic && matchDiff && matchSearch;
  });

  if (showIDE && selected) {
    return (
      <ArenaIDE
        key={selected.id}
        theme={theme}
        toggleTheme={toggleTheme}
        selected={selected}
        setSelected={handleSetSelected}
        setShowIDE={handleSetShowIDE}
      />
    );
  }

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="w-full space-y-6 pb-16">
        {/* Header — 8px grid */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: border }}>
          <div>
            <h1 className="text-base font-headline font-bold tracking-tight" style={{ color: textPri }}>
              Arena
            </h1>
            <p className="text-xs mt-2" style={{ color: textSec }}>
              Interactive coding workspace with test runner and mentor hints.
            </p>
          </div>
          <button
            type="button"
            onClick={() => { handleSetSelected(ARENA_QUESTIONS[0]); handleSetShowIDE(true); }}
            className="plan-btn-flow h-10 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer shrink-0"
            style={{ background: btnBg, color: btnFg, border: btnBorder }}
          >
            <span className="material-symbols-outlined !text-[16px]">code</span>
            <span>Open IDE</span>
          </button>
        </div>

        {/* Search & Filters — 8px grid */}
        <div
          className="rounded-2xl p-4 space-y-4"
          style={{ background: cardBg, border: `1px solid ${border}` }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative flex-1 min-w-[200px]">
              <span
                className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 !text-[16px]"
                style={{ color: textSec }}
              >
                search
              </span>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search problems..."
                className="w-full h-10 pl-10 pr-4 rounded-lg text-[13px] outline-none"
                style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {DIFFS.map(d => {
                const active = diffFilter === d;
                const ds = d !== 'All' ? getDiffStyle(d, isDark) : null;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiffFilter(d)}
                    className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-medium cursor-pointer"
                    style={
                      active
                        ? (ds
                          ? { background: ds.bg, color: ds.color, border: `1px solid ${ds.border}` }
                          : { background: btnBg, color: btnFg, border: btnBorder })
                        : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                    }
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {TOPICS.map(t => {
              const active = topicFilter === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopicFilter(t)}
                  className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-medium cursor-pointer"
                  style={
                    active
                      ? { background: btnBg, color: btnFg, border: btnBorder }
                      : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                  }
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {/* Question List — 8px grid */}
        <div className="rounded-2xl overflow-hidden" style={{ background: cardBg, border: `1px solid ${border}` }}>
          <div
            className="hidden sm:grid grid-cols-12 items-center h-10 px-6 text-[11px] font-medium uppercase tracking-[0.06em] border-b"
            style={{ color: textSec, borderColor: border }}
          >
            <span className="col-span-1">#</span>
            <span className="col-span-5">Problem</span>
            <span className="col-span-2">Topic</span>
            <span className="col-span-2">Difficulty</span>
            <span className="col-span-2 text-right">Action</span>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-16 px-6 space-y-2" style={{ color: textSec }}>
              <span className="material-symbols-outlined !text-[32px] opacity-60">search_off</span>
              <p className="text-[13px]">No problems match these filters.</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: border }}>
              {filtered.map(q => {
                const ds = getDiffStyle(q.diff, isDark);
                const solved = solvedSlugs.has(q.slug);
                return (
                  <div
                    key={q.id}
                    className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 px-6 py-4 transition-colors"
                    onMouseEnter={e => {
                      e.currentTarget.style.background = isDark
                        ? 'rgba(255,255,255,0.03)'
                        : 'rgba(9,9,11,0.025)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <span className="hidden sm:block sm:col-span-1 text-xs font-mono" style={{ color: textSec }}>
                      {String(q.number).padStart(2, '0')}
                    </span>

                    <div className="sm:col-span-5 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-[13px] font-semibold truncate" style={{ color: textPri }}>
                          {q.title}
                        </h3>
                        {solved && (
                          <span
                            className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
                            style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}
                          >
                            Solved
                          </span>
                        )}
                      </div>
                      {q.companies?.length > 0 && (
                        <p className="text-[11px] mt-1 truncate" style={{ color: textSec }}>
                          {q.companies.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-2 text-xs" style={{ color: textSec }}>
                      {q.topic}
                    </div>

                    <div className="sm:col-span-2">
                      <span
                        className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-md"
                        style={{ background: ds.bg, color: ds.color, border: `1px solid ${ds.border}` }}
                      >
                        {q.diff}
                      </span>
                    </div>

                    <div className="sm:col-span-2 flex items-center sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => { handleSetSelected(q); handleSetShowIDE(true); }}
                        className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                        style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                      >
                        Solve
                      </button>
                      {q.slug && (
                        <a
                          href={`https://leetcode.com/problems/${q.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="plan-btn-flow h-8 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1"
                          style={{ background: inputBg, color: textSec, border: `1px solid ${border}` }}
                          title="Open on LeetCode"
                        >
                          <span>LC</span>
                          <span className="material-symbols-outlined !text-[14px]">open_in_new</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default ArenaPage;
