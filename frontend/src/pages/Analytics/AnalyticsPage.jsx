import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import SignInModal from '../../components/login/SignInModal.jsx';
import api from '../../utils/api.js';

/* ── Standard Curriculum Catalog with Prerequisites ── */
const CURRICULUM_CATALOG = [
  { slug: 'array', name: 'Arrays & Prefix Sum', category: 'Fundamentals', minPreReq: 'None', level: 'Foundation', keyConcepts: ['Index manipulation', 'Prefix sums', 'Kadane algorithm', 'In-place rotations'] },
  { slug: 'string', name: 'Strings & Parsing', category: 'Fundamentals', minPreReq: 'None', level: 'Foundation', keyConcepts: ['Palindromes', 'Anagrams', 'Two-pointer scans', 'Substrings'] },
  { slug: 'two-pointers', name: 'Two Pointers & Sliding Window', category: 'Techniques', minPreReq: 'Arrays', level: 'Foundation', keyConcepts: ['Opposite pointers', 'Dynamic sliding window', 'Monotonic deques'] },
  { slug: 'binary-search', name: 'Binary Search', category: 'Techniques', minPreReq: 'Arrays', level: 'Foundation', keyConcepts: ['Search space division', 'Binary search on answer', 'Matrix search'] },
  { slug: 'stack', name: 'Stack & Monotonic Stack', category: 'Data Structures', minPreReq: 'Arrays', level: 'Foundation', keyConcepts: ['Parentheses matching', 'Monotonic stack (O(n))', 'Expression evaluation'] },
  { slug: 'hash-table', name: 'Hash Tables & Sets', category: 'Data Structures', minPreReq: 'Arrays', level: 'Foundation', keyConcepts: ['O(1) lookup', 'Frequency maps', 'Collision resolution', 'LRU Design'] },
  { slug: 'linked-list', name: 'Linked Lists', category: 'Data Structures', minPreReq: 'None', level: 'Foundation', keyConcepts: ['Fast & slow pointers', 'List reversal', 'Merge operations', 'Cycle detection'] },
  { slug: 'tree', name: 'Binary Trees & Traversals', category: 'Hierarchical', minPreReq: 'Recursion', level: 'Foundation', keyConcepts: ['DFS (pre/in/post-order)', 'BFS level-order', 'Lowest Common Ancestor'] },
  { slug: 'binary-search-tree', name: 'Binary Search Trees (BST)', category: 'Hierarchical', minPreReq: 'Binary Trees', level: 'Intermediate', keyConcepts: ['Inorder sorted property', 'BST validation', 'Insertion & deletion'] },
  { slug: 'sorting', name: 'Sorting & Divide and Conquer', category: 'Algorithms', minPreReq: 'Arrays', level: 'Foundation', keyConcepts: ['Merge Sort', 'QuickSelect O(n)', 'Custom comparators', 'Inversion counting'] },
  { slug: 'greedy', name: 'Greedy Algorithms', category: 'Algorithms', minPreReq: 'Sorting', level: 'Intermediate', keyConcepts: ['Interval scheduling', 'Activity selection', 'Optimal local choices'] },
  { slug: 'backtracking', name: 'Backtracking & Recursion', category: 'Algorithms', minPreReq: 'Recursion, Stack', level: 'Intermediate', keyConcepts: ['State exploration', 'Pruning branches', 'Permutations & Subsets'] },
  { slug: 'dynamic-programming', name: 'Dynamic Programming', category: 'Advanced', minPreReq: 'Recursion, Arrays, Math', level: 'Advanced', keyConcepts: ['Overlapping subproblems', 'Optimal substructure', 'Memoization & Tabulation', '0/1 Knapsack'] },
  { slug: 'graph', name: 'Graph Theory & BFS/DFS', category: 'Advanced', minPreReq: 'Trees, Queue, Stack', level: 'Advanced', keyConcepts: ['Adjacency lists', 'BFS shortest path', 'Cycle detection', 'Topological Sort'] },
  { slug: 'shortest-path', name: 'Advanced Graphs (Dijkstra / MST)', category: 'Advanced', minPreReq: 'Graphs, Priority Queue', level: 'Advanced', keyConcepts: ['Dijkstra algorithm', 'Prim / Kruskal MST', 'Disjoint Set Union (DSU)'] },
  { slug: 'bit-manipulation', name: 'Bit Manipulation & Bitmasks', category: 'Low Level', minPreReq: 'Math', level: 'Intermediate', keyConcepts: ['Bitwise operators', 'XOR cancellations', 'Bitmask DP states', 'Power of two tricks'] },
  { slug: 'math', name: 'Math & Number Theory', category: 'Foundations', minPreReq: 'None', level: 'Foundation', keyConcepts: ['Prime sieves', 'GCD / Euclidean', 'Modular arithmetic', 'Combinatorics'] },
  { slug: 'trie', name: 'Trie (Prefix Tree)', category: 'Advanced DS', minPreReq: 'Trees, Hash Tables', level: 'Advanced', keyConcepts: ['Prefix queries', 'Autocomplete models', 'Bitwise Trie for XOR'] },
  { slug: 'segment-tree', name: 'Segment Tree & Fenwick (BIT)', category: 'Expert DS', minPreReq: 'Binary Search, Trees, Arrays', level: 'Expert', keyConcepts: ['Range query in O(log n)', 'Point / Range updates', 'Lazy propagation'] },
];

function getMasteryTier(solved, isDark) {
  if (solved >= 40) return { key: 'mastered', label: 'Mastered', color: isDark ? '#C4B5FD' : '#6D28D9', bg: isDark ? 'rgba(167,139,250,0.14)' : 'rgba(109,40,217,0.08)', next: null };
  if (solved >= 20) return { key: 'proficient', label: 'Proficient', color: isDark ? '#E4E4E7' : '#18181B', bg: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(9,9,11,0.07)', next: 40 };
  if (solved >= 5)  return { key: 'intermediate', label: 'Intermediate', color: isDark ? '#A1A1AA' : '#52525B', bg: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.05)', next: 20 };
  return { key: 'novice', label: 'Novice', color: isDark ? '#71717A' : '#71717A', bg: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(9,9,11,0.04)', next: 5 };
}

/* ── Clean High-Contrast Difficulty Donut ── */
function SolvedDonut({ easy, medium, hard, isDark, textPri, textSec }) {
  const R = 40;
  const circ = 2 * Math.PI * R;
  const total = easy + medium + hard;

  const track = isDark ? '#222226' : '#E4E4E7';
  const cEasy = isDark ? '#34D399' : '#10B981';
  const cMed  = isDark ? '#FBBF24' : '#F59E0B';
  const cHard = isDark ? '#F87171' : '#EF4444';

  const segments = [
    { key: 'easy', val: easy, color: cEasy },
    { key: 'medium', val: medium, color: cMed },
    { key: 'hard', val: hard, color: cHard },
  ].filter(s => s.val > 0);

  const gap = segments.length > 1 ? 2.5 : 0;
  let offset = 0;
  const arcs = segments.map(s => {
    const rawLen = total > 0 ? (s.val / total) * circ : 0;
    const drawLen = Math.max(rawLen - gap, 3);
    const arc = { ...s, drawLen, offset };
    offset += rawLen;
    return arc;
  });

  return (
    <div className="relative shrink-0 w-32 h-32">
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={R} fill="none" stroke={track} strokeWidth="9" />
        {arcs.map(arc => (
          <circle
            key={arc.key}
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={arc.color}
            strokeWidth="9"
            strokeDasharray={`${arc.drawLen} ${circ}`}
            strokeDashoffset={`-${arc.offset}`}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold font-mono tracking-tight" style={{ color: textPri }}>{total}</span>
        <span className="text-[11px] mt-0.5" style={{ color: textSec }}>solved</span>
      </div>
    </div>
  );
}

function AnalyticsPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)';
  const surfLow = isDark ? '#18181B' : '#EAEAEF';
  const border  = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const accent  = isDark ? '#A78BFA' : '#7C3AED';
  const btnBg   = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg   = isDark ? '#09090B' : '#18181B';
  const btnBorder = isDark ? 'none' : '1px solid rgba(124,58,237,0.28)';

  const navigate = useNavigate();
  const { user, isGuest } = useAuth();
  const userId = user?.id ?? 'guest';

  const readCachedDash = () => {
    try {
      const a = JSON.parse(localStorage.getItem(`algomind_dash_analytics_${userId}`) || 'null');
      if (a?.platforms) return a;
    } catch {}
    try {
      const scope = user?.id ? String(user.id) : 'anon';
      const raw = JSON.parse(localStorage.getItem(`algomind_api_cache_v1:${scope}:/analytics/dashboard/`) || 'null');
      if (raw?.data?.platforms) return raw.data;
    } catch {}
    return null;
  };
  const initialDash = readCachedDash();

  const readCachedRecent = () => {
    try {
      const cached = JSON.parse(localStorage.getItem(`algomind_analytics_recent_${userId}`) || 'null');
      if (Array.isArray(cached) && cached.length > 0) return cached;
    } catch {}
    try {
      const scope = user?.id ? String(user.id) : 'anon';
      const raw = JSON.parse(localStorage.getItem(`algomind_api_cache_v1:${scope}:/analytics/recent-submissions/`) || 'null');
      if (Array.isArray(raw?.data?.submissions)) return raw.data.submissions;
    } catch {}
    return [];
  };

  const [solvedTab,       setSolvedTab]       = useState('total');
  const [platforms,       setPlatforms]       = useState(() => initialDash?.platforms ?? null);
  const [summary,         setSummary]         = useState(() => initialDash?.summary ?? null);
  const [rawTopics,       setRawTopics]       = useState(() => initialDash?.weakAreas ?? []);
  const [recentSubs,      setRecentSubs]      = useState(() => readCachedRecent());
  const [loadError,       setLoadError]       = useState('');
  const [refreshing,      setRefreshing]      = useState('');
  const [showSignIn,      setShowSignIn]      = useState(false);
  const [selectedTopic,   setSelectedTopic]   = useState(null);
  const [adaptiveRecs,    setAdaptiveRecs]    = useState(null);
  const [showAllMastered, setShowAllMastered] = useState(false);
  const [showAllNovice,   setShowAllNovice]   = useState(false);

  const hasRealData = Array.isArray(platforms) && platforms.length > 0;

  const loadAnalytics = async (bypassCache = false) => {
    setLoadError('');
    const opts = bypassCache ? { noCache: true } : {};

    try {
      const d = await api.get('/analytics/dashboard/', opts);
      const nextPlats = Array.isArray(d?.platforms) ? d.platforms : [];
      const nextSumm = d?.summary ?? {};
      setPlatforms(nextPlats);
      setSummary(nextSumm);
      try {
        const prev = JSON.parse(localStorage.getItem(`algomind_dash_analytics_${userId}`) || '{}');
        localStorage.setItem(`algomind_dash_analytics_${userId}`, JSON.stringify({
          ...prev,
          platforms: nextPlats,
          summary: nextSumm,
          ts: Date.now(),
        }));
      } catch {}
    } catch (err) {
      setLoadError(err?.detail || err?.message || 'Could not load analytics data right now.');
      setPlatforms(prev => (prev === null ? [] : prev));
    }

    api.get('/analytics/weak-areas/', opts)
      .then(d => {
        const list = Array.isArray(d?.weak_areas) ? d.weak_areas : [];
        setRawTopics(list);
        try {
          const prev = JSON.parse(localStorage.getItem(`algomind_dash_analytics_${userId}`) || '{}');
          localStorage.setItem(`algomind_dash_analytics_${userId}`, JSON.stringify({ ...prev, weakAreas: list, ts: Date.now() }));
        } catch {}
      })
      .catch(() => {});

    api.get('/analytics/recent-submissions/', opts)
      .then(d => {
        const subs = Array.isArray(d?.submissions) ? d.submissions : [];
        setRecentSubs(subs);
        try { localStorage.setItem(`algomind_analytics_recent_${userId}`, JSON.stringify(subs)); } catch {}
      })
      .catch(() => {});

    if (!isGuest) {
      api.get('/analytics/recommendations/?limit=6', opts)
        .then(d => { if (d) setAdaptiveRecs(d); })
        .catch(() => {});
    }
  };

  useEffect(() => {
    loadAnalytics(false);
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshPlatform = async (platform) => {
    setRefreshing(platform);
    try {
      const updated = await api.post(`/analytics/refresh/${platform}/`);
      setPlatforms(prev => (Array.isArray(prev) ? prev.map(p => p.platform_name === platform ? updated : p) : [updated]));
      loadAnalytics(true);
    } catch { /* ignore */ }
    finally { setRefreshing(''); }
  };

  const statsFor = (platformName) => {
    const lcPlatform = platforms?.find(pl => pl.platform_name === 'leetcode');
    const lcStats = lcPlatform?.stats ?? {};
    const lcStreak = lcStats.streak ?? 0;
    const lcMaxStreak = lcStats.max_streak || lcStreak || 0;

    if (platformName === 'total') {
      return {
        easy:          summary?.easy_solved   ?? platforms?.reduce((s, p) => s + (p.stats?.easy_solved ?? 0), 0) ?? 0,
        medium:        summary?.medium_solved ?? platforms?.reduce((s, p) => s + (p.stats?.medium_solved ?? 0), 0) ?? 0,
        hard:          summary?.hard_solved   ?? platforms?.reduce((s, p) => s + (p.stats?.hard_solved ?? 0), 0) ?? 0,
        total:         summary?.total_problems_solved ?? 0,
        rating:        summary?.average_rating ?? 0,
        currentStreak: lcStreak,
        maxStreak:     lcMaxStreak,
        url:           null,
      };
    }
    const p = platforms?.find(pl => pl.platform_name === platformName);
    const s = p?.stats ?? {};
    const cStreak = s.streak ?? 0;
    const mStreak = s.max_streak || s.streak || 0;
    return {
      easy:          s.easy_solved ?? 0,
      medium:        s.medium_solved ?? 0,
      hard:          s.hard_solved ?? 0,
      total:         s.problems_solved ?? 0,
      rating:        s.rating ?? 0,
      currentStreak: cStreak,
      maxStreak:     mStreak,
      url:           platformName === 'leetcode'   ? `https://leetcode.com/u/${p?.handle ?? ''}/`
                   : platformName === 'codeforces' ? `https://codeforces.com/profile/${p?.handle ?? ''}`
                   : null,
    };
  };

  const currentStats = statsFor(solvedTab);

  const mergedCurriculum = useMemo(() => {
    const solvedMap = new Map();
    rawTopics.forEach(t => {
      const slug = (t.topic_slug || '').toLowerCase();
      solvedMap.set(slug, (solvedMap.get(slug) || 0) + (t.problems_solved || 0));
    });

    return CURRICULUM_CATALOG.map(item => {
      let solved = solvedMap.get(item.slug) || 0;
      if (item.slug === 'array' && !solved) solved = solvedMap.get('arrays') || 0;
      if (item.slug === 'string' && !solved) solved = solvedMap.get('strings') || 0;
      if (item.slug === 'tree' && !solved) solved = solvedMap.get('trees') || 0;
      if (item.slug === 'graph' && !solved) solved = solvedMap.get('graphs') || 0;
      return { ...item, problems_solved: solved, tier: getMasteryTier(solved, isDark) };
    }).sort((a, b) => b.problems_solved - a.problems_solved);
  }, [rawTopics, isDark]);

  const masteredTopics = useMemo(
    () => mergedCurriculum.filter(t => t.problems_solved >= 20),
    [mergedCurriculum]
  );
  const noviceTopics = useMemo(
    () => mergedCurriculum.filter(t => t.problems_solved < 20),
    [mergedCurriculum]
  );

  const displayedMastered = showAllMastered ? masteredTopics : masteredTopics.slice(0, 5);
  const displayedNovice   = showAllNovice ? noviceTopics : noviceTopics.slice(0, 5);

  const availablePlatforms = [
    { key: 'total', label: 'Total' },
    ...(platforms ?? []).map(p => ({
      key: p.platform_name,
      label: p.platform_name === 'leetcode' ? 'LeetCode' : p.platform_name === 'codeforces' ? 'CF' : p.platform_name,
    })),
  ];

  const handleStartLearning = (topic) => {
    const isMastered = topic.problems_solved >= 20;
    navigate(`/plan-view?topic=${topic.slug}&action=teach${isMastered ? '&tier=mastered' : ''}`);
  };

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="space-y-6 w-full pb-10 page-enter">

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-bold font-headline tracking-tight" style={{ color: textPri }}>
              Analytics &amp; Mastery
            </h1>
            <p className="text-sm mt-1 leading-relaxed" style={{ color: textSec }}>
              Verified problem distribution, platform sync, and topic depth.
            </p>
          </div>
          {platforms !== null && availablePlatforms.length > 1 && (
            <div
              className="relative inline-grid p-1 rounded-lg self-start sm:self-auto"
              style={{
                gridTemplateColumns: `repeat(${availablePlatforms.length}, minmax(76px, 1fr))`,
                background: surfLow,
                border: `1px solid ${border}`,
              }}
            >
              {/* Smooth 60fps GPU sliding active pill */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-md transition-transform duration-200 ease-out will-change-transform"
                style={{
                  width: `calc((100% - 8px) / ${availablePlatforms.length})`,
                  transform: `translate3d(${Math.max(0, availablePlatforms.findIndex(x => x.key === solvedTab)) * 100}%, 0, 0)`,
                  background: btnBg,
                  border: isDark ? 'none' : '1px solid rgba(9,9,11,0.10)',
                  boxShadow: isDark ? 'none' : '0 2px 8px -2px rgba(9,9,11,0.10)',
                }}
              />
              {availablePlatforms.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSolvedTab(key)}
                  className="relative z-[1] px-3 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={{ color: solvedTab === key ? btnFg : textSec }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Loading */}
        {platforms === null && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-28 rounded-2xl shimmer" style={{ border: `1px solid ${border}` }} />
            ))}
          </div>
        )}

        {/* Guest banner */}
        {isGuest && (
          <div className="flex items-center justify-between gap-4 rounded-xl px-4 py-3"
            style={{ background: cardBg, border: `1px solid ${border}` }}>
            <div>
              <p className="text-xs font-semibold" style={{ color: textPri }}>Guest mode</p>
              <p className="text-xs mt-0.5" style={{ color: textSec }}>Sign in to save progress and sync platform analytics.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowSignIn(true)}
              className="shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: btnBg, color: btnFg, border: btnBorder }}
            >
              Sign In
            </button>
          </div>
        )}

        {/* Error banner with Retry (never falsely claims no platforms connected) */}
        {loadError && (
          <div className="flex items-center justify-between gap-4 rounded-xl px-4 py-3"
            style={{ background: isDark ? 'rgba(217,119,119,0.10)' : 'rgba(184,50,50,0.08)', border: `1px solid ${isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)'}` }}>
            <div>
              <p className="text-xs font-semibold" style={{ color: isDark ? '#D97777' : '#B83232' }}>Analytics failed to load</p>
              <p className="text-xs mt-0.5" style={{ color: textSec }}>{loadError}</p>
            </div>
            <button
              type="button"
              onClick={() => loadAnalytics(true)}
              className="shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: btnBg, color: btnFg, border: btnBorder }}
            >
              Retry
            </button>
          </div>
        )}

        {/* No platforms banner */}
        {platforms !== null && !hasRealData && !loadError && (
          <div className="flex items-center justify-between gap-4 rounded-xl px-4 py-3"
            style={{ background: cardBg, border: `1px solid ${border}` }}>
            <div>
              <p className="text-xs font-semibold" style={{ color: textPri }}>No platforms connected</p>
              <p className="text-xs mt-0.5" style={{ color: textSec }}>Connect LeetCode or Codeforces in Settings to track verified metrics.</p>
            </div>
          </div>
        )}

        {platforms !== null && (
          <>
            {/* 4-Column KPI Matrix */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Problems Solved',
                  value: currentStats.total,
                  suffix: 'total',
                  meta: `${currentStats.easy}E · ${currentStats.medium}M · ${currentStats.hard}H`,
                  accentColor: accent,
                },
                {
                  label: solvedTab === 'codeforces' ? 'CF Streak' : 'Platform Streak',
                  value: `${currentStats.currentStreak}d`,
                  suffix: 'active',
                  meta: `Best ${currentStats.maxStreak} days`,
                  accentColor: isDark ? '#D4A85E' : '#A16207',
                },
                {
                  label: 'Contest Rating',
                  value: currentStats.rating > 0 ? currentStats.rating : 'Unrated',
                  suffix: '',
                  meta: 'Verified standing',
                  accentColor: textPri,
                },
                {
                  label: 'Connected Sync',
                  value: platforms.length,
                  suffix: platforms.length === 1 ? 'source' : 'sources',
                  meta: platforms.map(p => p.platform_name).join(' · ') || 'None linked',
                  accentColor: isDark ? '#6BBF97' : '#2F855A',
                },
              ].map((kpi, idx) => (
                <section
                  key={kpi.label}
                  className={`rounded-2xl p-5 flex flex-col justify-between gap-3 dash-card-hover task-card-anim stagger-${idx + 1}`}
                  style={{ background: cardBg, border: `1px solid ${border}` }}
                >
                  <span className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: textSec }}>
                    {kpi.label}
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold font-mono tracking-tight" style={{ color: kpi.accentColor }}>
                      {kpi.value}
                    </span>
                    {kpi.suffix && (
                      <span className="text-xs" style={{ color: textSec }}>{kpi.suffix}</span>
                    )}
                  </div>
                  <span className="text-xs font-mono truncate" style={{ color: textSec }}>
                    {kpi.meta}
                  </span>
                </section>
              ))}
            </div>

            {/* Matrix Row: Distribution + Connected Platforms */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <section
                className="lg:col-span-7 rounded-2xl p-6 flex flex-col justify-between gap-5 dash-card-hover"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: `1px solid ${border}` }}>
                  <div>
                    <h2 className="font-semibold" style={{ color: textPri }}>Problem Distribution</h2>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>Breakdown by difficulty tier</p>
                  </div>
                  {currentStats.url && (
                    <a
                      href={currentStats.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium"
                      style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                    >
                      <span>Profile</span>
                      <span className="material-symbols-outlined !text-[14px]">open_in_new</span>
                    </a>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-8 my-auto">
                  <SolvedDonut
                    easy={currentStats.easy}
                    medium={currentStats.medium}
                    hard={currentStats.hard}
                    isDark={isDark}
                    textPri={textPri}
                    textSec={textSec}
                  />
                  <div className="flex-1 w-full space-y-4">
                    {[
                      { label: 'Easy',   val: currentStats.easy,   barColor: isDark ? '#34D399' : '#10B981', textColor: isDark ? '#34D399' : '#047857' },
                      { label: 'Medium', val: currentStats.medium, barColor: isDark ? '#FBBF24' : '#F59E0B', textColor: isDark ? '#FBBF24' : '#B45309' },
                      { label: 'Hard',   val: currentStats.hard,   barColor: isDark ? '#F87171' : '#EF4444', textColor: isDark ? '#F87171' : '#B91C1C' },
                    ].map(({ label, val, barColor, textColor }) => {
                      const pct = currentStats.total > 0 ? Math.round((val / currentStats.total) * 100) : 0;
                      return (
                        <div key={label}>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-semibold" style={{ color: textColor }}>{label}</span>
                            <span className="font-mono" style={{ color: textSec }}>
                              <strong style={{ color: textPri }}>{val}</strong> ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden" style={{ background: isDark ? '#1F1F24' : '#E2E2E7' }}>
                            <div
                              className="h-full w-full rounded-full transition-transform duration-500 ease-out"
                              style={{ transform: `scaleX(${pct / 100})`, transformOrigin: 'left center', background: barColor }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section
                className="lg:col-span-5 rounded-2xl p-6 flex flex-col justify-between gap-4 dash-card-hover"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <div className="flex items-center justify-between pb-3" style={{ borderBottom: `1px solid ${border}` }}>
                  <div>
                    <h2 className="font-semibold" style={{ color: textPri }}>Connected Platforms</h2>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>Synced coding profiles</p>
                  </div>
                </div>

                <div className="space-y-3 my-auto">
                  {platforms.length === 0 ? (
                    <div className="rounded-xl p-5 text-center" style={{ background: surfLow, border: `1px solid ${border}` }}>
                      <p className="text-xs" style={{ color: textSec }}>Connect LeetCode or Codeforces in Settings.</p>
                    </div>
                  ) : (
                    platforms.map(p => {
                      const s = p.stats ?? {};
                      return (
                        <div
                          key={p.id}
                          className="rounded-xl p-4 flex items-center justify-between gap-3"
                          style={{ background: surfLow, border: `1px solid ${border}` }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold capitalize" style={{ color: textPri }}>{p.platform_name}</span>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                                style={{ background: isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)', color: accent }}>
                                Active
                              </span>
                            </div>
                            <p className="text-xs font-mono truncate mt-1" style={{ color: textSec }}>
                              @{p.handle} · {s.problems_solved ?? 0} solved · {s.streak ?? 0}d
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={refreshing === p.platform_name}
                              onClick={() => refreshPlatform(p.platform_name)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-40"
                              style={{ background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.05)', color: textPri }}
                              title="Refresh stats"
                            >
                              <span className={`material-symbols-outlined !text-[16px] ${refreshing === p.platform_name ? 'animate-spin' : ''}`}>sync</span>
                            </button>
                            <a
                              href={p.platform_name === 'leetcode' ? `https://leetcode.com/u/${p.handle}/` : `https://codeforces.com/profile/${p.handle}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-8 h-8 rounded-lg flex items-center justify-center"
                              style={{ background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.05)', color: textSec }}
                            >
                              <span className="material-symbols-outlined !text-[16px]">open_in_new</span>
                            </a>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>

            {/* Topic Mastery Matrix */}
            <div className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 className="font-semibold" style={{ color: textPri }}>Curriculum &amp; Topic Mastery</h2>
                  <p className="text-xs mt-0.5" style={{ color: textSec }}>
                    Select any topic to inspect prerequisites and launch guided practice.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                {[
                  {
                    title: 'Mastered & Proficient',
                    sub: '20+ verified solves',
                    items: displayedMastered,
                    totalCount: masteredTopics.length,
                    expanded: showAllMastered,
                    toggle: () => setShowAllMastered(v => !v),
                    emptyText: 'Solve 20+ problems in a topic to reach Proficient status.',
                    badgeStyle: { color: accent, bg: isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)' },
                  },
                  {
                    title: 'Focus Areas',
                    sub: 'Novice & intermediate topics',
                    items: displayedNovice,
                    totalCount: noviceTopics.length,
                    expanded: showAllNovice,
                    toggle: () => setShowAllNovice(v => !v),
                    emptyText: 'Every tracked curriculum topic has reached Proficient status.',
                    badgeStyle: { color: textSec, bg: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.05)' },
                  },
                ].map(col => (
                  <section
                    key={col.title}
                    className="rounded-2xl overflow-hidden"
                    style={{ background: cardBg, border: `1px solid ${border}` }}
                  >
                    <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${border}` }}>
                      <div>
                        <h3 className="font-semibold" style={{ color: textPri }}>{col.title}</h3>
                        <p className="text-xs mt-0.5" style={{ color: textSec }}>{col.sub}</p>
                      </div>
                      <span className="text-xs font-mono px-2.5 py-0.5 rounded-md" style={{ color: col.badgeStyle.color, background: col.badgeStyle.bg }}>
                        {col.totalCount}
                      </span>
                    </div>

                    <div className="divide-y" style={{ borderColor: border }}>
                      {col.items.map(t => (
                        <button
                          key={t.slug}
                          type="button"
                          onClick={() => setSelectedTopic(t)}
                          className="analytics-topic-row w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.03] cursor-pointer"
                          style={{ borderColor: border }}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate" style={{ color: textPri }}>{t.name}</p>
                            <p className="text-xs font-mono mt-0.5" style={{ color: textSec }}>
                              {t.problems_solved} solved · {t.category}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-medium px-2 py-0.5 rounded-md" style={{ background: t.tier.bg, color: t.tier.color }}>
                              {t.tier.label}
                            </span>
                            <span className="material-symbols-outlined !text-[16px]" style={{ color: textSec }}>chevron_right</span>
                          </div>
                        </button>
                      ))}
                      {col.totalCount === 0 && (
                        <p className="text-xs text-center py-10 px-5" style={{ color: textSec }}>{col.emptyText}</p>
                      )}
                    </div>

                    {col.totalCount > 5 && (
                      <div className="px-5 py-3" style={{ borderTop: `1px solid ${border}` }}>
                        <button
                          type="button"
                          onClick={col.toggle}
                          className="w-full py-2 rounded-lg text-xs font-medium cursor-pointer"
                          style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                        >
                          {col.expanded ? 'Show Less' : `Show All (${col.totalCount})`}
                        </button>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </div>

            {/* Recent Accepted Submissions — Single-row separated list, 60fps slide-through */}
            <section className="rounded-2xl p-5 sm:p-6 space-y-4" style={{ background: cardBg, border: `1px solid ${border}` }}>
              <div className="flex items-baseline justify-between gap-2 pb-1">
                <div>
                  <h2 className="font-semibold" style={{ color: textPri }}>Recent Accepted Submissions</h2>
                  <p className="text-xs mt-0.5" style={{ color: textSec }}>Latest verified solves from connected platforms</p>
                </div>
                {recentSubs.length > 0 && (
                  <span className="text-xs font-mono" style={{ color: textSec }}>
                    {Math.min(recentSubs.length, 10)} shown
                  </span>
                )}
              </div>

              {recentSubs.length === 0 ? (
                <p className="text-xs py-10 text-center" style={{ color: textSec }}>
                  No recent submissions found yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {recentSubs.slice(0, 10).map((sub, i) => {
                    const isLc = sub.platform === 'leetcode';
                    const platformLabel = isLc ? 'LC' : 'CF';
                    const dateStr = sub.timestamp
                      ? new Date((sub.timestamp > 1e12 ? sub.timestamp : sub.timestamp * 1000)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                      : '—';
                    return (
                      <a
                        key={sub.slug ?? i}
                        href={sub.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="analytics-sub-row flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 rounded-xl hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        style={{
                          background: surfLow,
                          border: `1px solid ${border}`,
                          animationDelay: `${Math.min(i, 8) * 35}ms`,
                        }}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-mono font-semibold shrink-0"
                            style={{
                              background: isLc
                                ? (isDark ? 'rgba(167,139,250,0.12)' : '#FFFFFF')
                                : (isDark ? 'rgba(95,168,133,0.12)' : '#FFFFFF'),
                              color: isLc ? accent : (isDark ? '#6BBF97' : '#2F855A'),
                              border: `1px solid ${border}`,
                            }}
                          >
                            {platformLabel}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate" style={{ color: textPri }}>
                              {sub.title}
                            </p>
                            <p className="text-xs font-mono mt-0.5 truncate" style={{ color: textSec }}>
                              {sub.language || '—'} · {dateStr}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className="text-xs font-medium px-2.5 py-1 rounded-md"
                            style={{
                              background: isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.10)',
                              color: isDark ? '#6BBF97' : '#2F855A',
                            }}
                          >
                            Accepted
                          </span>
                          <span
                            className="analytics-sub-arrow material-symbols-outlined !text-[16px] opacity-40"
                            style={{ color: textSec }}
                          >
                            arrow_forward
                          </span>
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ── Adaptive Recommendations & Revisions (monochrome theme) ── */}
            {adaptiveRecs && Array.isArray(adaptiveRecs.recommendations) && adaptiveRecs.recommendations.length > 0 && (
              <section
                className="rounded-2xl p-6 space-y-4"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: textPri }}>
                      Adaptive Recommendations &amp; Revisions
                    </h2>
                    <p className="text-xs mt-1" style={{ color: textSec }}>
                      Prioritized by spaced-repetition due dates and recurring topic gaps
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className="px-2.5 py-1 rounded-md font-mono"
                      style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                    >
                      Due: {adaptiveRecs.due_revisions_count ?? 0}
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-md font-mono"
                      style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}
                    >
                      Gaps: {adaptiveRecs.persistent_gaps_count ?? 0}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {adaptiveRecs.recommendations.map((rec) => (
                    <div
                      key={rec.topic_slug}
                      className="rounded-xl p-4 flex flex-col justify-between gap-3"
                      style={{ background: surfLow, border: `1px solid ${border}` }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className="text-[11px] font-medium uppercase tracking-[0.06em] px-2 py-0.5 rounded"
                            style={{
                              background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.06)',
                              color: textPri,
                              border: `1px solid ${border}`,
                            }}
                          >
                            {rec.category.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] font-mono capitalize" style={{ color: textSec }}>
                            {rec.recommended_difficulty} · {rec.interval_days}d
                          </span>
                        </div>
                        <p className="text-[13px] font-semibold" style={{ color: textPri }}>{rec.topic_name}</p>
                        <p className="text-xs mt-1 leading-relaxed" style={{ color: textSec }}>{rec.reason}</p>
                      </div>

                      {rec.suggested_problem ? (
                        <button
                          type="button"
                          onClick={() => navigate(rec.suggested_problem.slug ? `/arena/${rec.suggested_problem.slug}` : '/arena')}
                          className="plan-btn-flow w-full h-8 px-3 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer"
                          style={{ background: btnBg, color: btnFg, border: btnBorder }}
                        >
                          <span className="truncate">{rec.suggested_problem.title}</span>
                          <span className="material-symbols-outlined !text-[14px] shrink-0 ml-2">arrow_forward</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono" style={{ color: textSec }}>
                          No problem link available
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Topic Details Modal */}
      {selectedTopic && (
        <div
          className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedTopic(null)}
        >
          <div
            className="modal-pop w-full max-w-lg rounded-2xl p-6 space-y-5"
            style={{ background: isDark ? '#141416' : '#F5F5F7', border: `1px solid ${border}` }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md" style={{ background: selectedTopic.tier.bg, color: selectedTopic.tier.color }}>
                    {selectedTopic.tier.label}
                  </span>
                  <span className="text-xs" style={{ color: textSec }}>{selectedTopic.category} · {selectedTopic.level}</span>
                </div>
                <h2 className="font-bold" style={{ color: textPri }}>{selectedTopic.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTopic(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                style={{ background: surfLow, color: textSec }}
              >
                <span className="material-symbols-outlined !text-[18px]">close</span>
              </button>
            </div>

            {(selectedTopic.level === 'Advanced' || selectedTopic.level === 'Expert') && selectedTopic.problems_solved < 5 && (
              <div className="p-3.5 rounded-xl" style={{ background: isDark ? 'rgba(217,119,119,0.10)' : 'rgba(184,50,50,0.08)', border: `1px solid ${isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)'}` }}>
                <p className="text-xs font-semibold" style={{ color: isDark ? '#D97777' : '#B83232' }}>Prerequisite notice</p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: textSec }}>
                  Recommended foundation: <strong style={{ color: textPri }}>{selectedTopic.minPreReq}</strong>.
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 p-4 rounded-xl" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <div>
                <p className="text-[11px]" style={{ color: textSec }}>Solved</p>
                <p className="text-sm font-mono font-semibold mt-0.5" style={{ color: textPri }}>{selectedTopic.problems_solved}</p>
              </div>
              <div>
                <p className="text-[11px]" style={{ color: textSec }}>Next Tier</p>
                <p className="text-sm font-mono font-semibold mt-0.5" style={{ color: accent }}>
                  {selectedTopic.tier.next ? `${selectedTopic.tier.next}` : 'Max'}
                </p>
              </div>
              <div>
                <p className="text-[11px]" style={{ color: textSec }}>Prereq</p>
                <p className="text-xs font-medium mt-1 truncate" style={{ color: textPri }}>{selectedTopic.minPreReq}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-[0.1em] mb-2.5" style={{ color: textSec }}>Key Concepts</p>
              <div className="grid grid-cols-2 gap-2">
                {selectedTopic.keyConcepts.map((c, idx) => (
                  <div key={idx} className="px-3 py-2 rounded-lg text-xs" style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>
                    {c}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3" style={{ borderTop: `1px solid ${border}` }}>
              <button
                type="button"
                onClick={() => setSelectedTopic(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
                style={{ background: 'transparent', color: textSec, border: `1px solid ${border}` }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleStartLearning(selectedTopic)}
                className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: btnBg, color: btnFg, border: btnBorder }}
              >
                {selectedTopic.problems_solved >= 20 ? 'Open Master II' : selectedTopic.problems_solved > 0 ? 'Continue Topic' : 'Start Topic'}
              </button>
            </div>
          </div>
        </div>
      )}

      <SignInModal
        isOpen={showSignIn}
        onClose={() => setShowSignIn(false)}
        onSuccess={() => setShowSignIn(false)}
      />
    </DashboardLayout>
  );
}

export default AnalyticsPage;
