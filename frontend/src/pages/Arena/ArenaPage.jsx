import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import ArenaIDE from '../../components/IDE/ArenaIDE.jsx';
import { ARENA_QUESTIONS } from '../../data/arenaQuestions.js';

const DIFFS = ['All', 'Easy', 'Medium', 'Hard'];
const PLATFORMS = ['All', 'LeetCode', 'Codeforces', 'AlgoMind'];
const PLATFORM_SUFFIX = { leetcode: 'L', codeforces: 'C', algomind: 'A' };
const PLATFORM_ORDER = { leetcode: 0, codeforces: 1, algomind: 2 };
const DIFF_RANK = { Easy: 1, Medium: 2, Hard: 3 };
const PAGE_SIZE = 50;

function formatProblemCode(q) {
  const pf = String(q.platform || 'leetcode').toLowerCase();
  if (pf === 'codeforces' && q.contestId && q.problemIndex) {
    return `${q.contestId}${q.problemIndex}`;
  }
  const suffix = PLATFORM_SUFFIX[pf] || 'L';
  return `${q.number}${suffix}`;
}

function compareCfIndex(aIdx, bIdx) {
  const pa = String(aIdx || '').toUpperCase().match(/^([A-Z]+)(\d*)$/);
  const pb = String(bIdx || '').toUpperCase().match(/^([A-Z]+)(\d*)$/);
  if (pa && pb) {
    if (pa[1] !== pb[1]) return pa[1].localeCompare(pb[1]);
    return (Number(pa[2]) || 0) - (Number(pb[2]) || 0);
  }
  return String(aIdx || '').localeCompare(String(bIdx || ''));
}

const QUESTION_TYPES = ['All', 'DSA', 'SQL', 'LLD / Design', 'Interactive', 'Concurrency', 'Shell'];
const SHELL_SLUGS = new Set(['valid-phone-numbers', 'word-frequency', 'transpose-file', 'tenth-line']);

const DATA_STRUCTURES = [
  'Arrays', 'Strings', 'Hash Table', 'Matrix', 'Linked List', 'Doubly-Linked List',
  'Stack', 'Monotonic Stack', 'Queue', 'Monotonic Queue', 'Heap',
  'Trees', 'BST', 'Trie', 'Graphs', 'Union Find',
  'Segment Tree', 'Fenwick Tree', 'Ordered Set', 'Data Stream', 'Suffix Array',
  'SQL', 'LLD',
];

const ALGORITHMS = [
  'Two Pointers', 'Sliding Window', 'Binary Search', 'Prefix Sum', 'Sorting',
  'Counting', 'Simulation', 'Enumeration', 'Recursion', 'Backtracking',
  'Greedy', 'DP', 'Memoization', 'Divide & Conquer',
  'BFS', 'DFS', 'Shortest Path', 'Topological Sort', 'Bipartite Graph',
  'Bit Manipulation', 'Bitmask', 'Math', 'Number Theory', 'Combinatorics',
  'Geometry', 'Game Theory', 'String Matching', 'Rolling Hash',
  'Intervals', 'Sweep Line', 'Quickselect', 'Randomized',
];

const TOPIC_ALIASES = {
  arrays: ['array', 'arrays'],
  strings: ['string', 'strings'],
  dp: ['dp', 'dynamic programming', 'dp on trees', 'knapsack problem', '0-1 knapsack'],
  trees: ['tree', 'trees', 'binary tree', 'lowest common ancestor', 'binary lifting'],
  graphs: ['graph', 'graphs', 'graph theory', 'directed acyclic graph', 'flow network'],
  heap: ['heap', 'priority queue', 'heap (priority queue)'],
  'hash table': ['hash', 'hash table', 'hashmap', 'hash function'],
  'linked list': ['linked list', 'linked-list'],
  'doubly-linked list': ['doubly-linked list', 'doubly linked list'],
  'binary search': ['binary search', 'binary-search'],
  bst: ['bst', 'binary search tree'],
  'union find': ['union find', 'union-find', 'dsu', 'disjoint set'],
  bfs: ['bfs', 'breadth-first search', 'bidirectional search'],
  dfs: ['dfs', 'depth-first search'],
  'segment tree': ['segment tree', 'sqrt decomposition'],
  'fenwick tree': ['fenwick tree', 'binary indexed tree'],
  'divide & conquer': ['divide and conquer', 'divide & conquer', 'merge sort', 'quicksort'],
  'shortest path': ['shortest path', "dijkstra's algorithm"],
  'string matching': ['string matching', 'knuth–morris–pratt', 'z algorithm', 'boyer–moore'],
  'monotonic stack': ['monotonic stack'],
  'monotonic queue': ['monotonic queue'],
  'ordered set': ['ordered set'],
  'data stream': ['data stream'],
  'suffix array': ['suffix array'],
  'bipartite graph': ['bipartite graph'],
  'game theory': ['game theory', 'minimax', 'zero-sum game'],
  'number theory': ['number theory', 'greatest common divisor', 'euclidean algorithm', 'prime factorization', 'primality test', "fermat's little theorem"],
  geometry: ['geometry', 'polygons'],
  sorting: ['sorting', 'counting sort', 'bucket sort', 'merge sort', 'quicksort'],
  sql: ['sql', 'database'],
  lld: ['lld', 'design', 'iterator'],
  queue: ['queue'],
  stack: ['stack', 'bracket sequences'],
  counting: ['counting'],
  simulation: ['simulation'],
  enumeration: ['enumeration'],
  memoization: ['memoization'],
  combinatorics: ['combinatorics'],
  bitmask: ['bitmask'],
  'rolling hash': ['rolling hash'],
  'sweep line': ['sweep line'],
  quickselect: ['quickselect'],
  randomized: ['randomized'],
};

function matchesQuestionType(q, typeFilter) {
  if (typeFilter === 'All') return true;
  const slug = String(q.slug || '').toLowerCase();
  const tp = String(q.topic || '').toLowerCase();
  const tags = (Array.isArray(q.tags) ? q.tags : []).map(t => String(t).toLowerCase());
  const isSql = tp === 'sql' || tags.some(t => t === 'sql' || t === 'database');
  const isShell = SHELL_SLUGS.has(slug) || tags.some(t => t.includes('shell'));
  const isLld = tp === 'lld' || tags.some(t => t === 'design' || t === 'lld' || t === 'iterator');
  const isInter = tags.some(t => t === 'interactive');
  const isConc = tags.some(t => t.includes('concurren') || t.includes('thread'));
  if (typeFilter === 'SQL') return isSql;
  if (typeFilter === 'Shell') return isShell;
  if (typeFilter === 'LLD / Design') return isLld;
  if (typeFilter === 'Interactive') return isInter;
  if (typeFilter === 'Concurrency') return isConc;
  if (typeFilter === 'DSA') return !isSql && !isShell && !isLld && !isConc;
  return true;
}

function matchesTopic(question, selectedTopic) {
  if (selectedTopic === 'All') return true;
  const st = String(selectedTopic || '').trim().toLowerCase();
  const candidates = [
    String(question.topic || '').trim().toLowerCase(),
    ...(Array.isArray(question.tags) ? question.tags.map(t => String(t).trim().toLowerCase()) : []),
  ];
  const aliases = TOPIC_ALIASES[st] || [st];
  return candidates.some(c => c === st || aliases.some(a => c === a || (a.length >= 4 && c.includes(a))));
}

function getBucketForSlug(slug) {
  let sum = 0;
  for (let i = 0; i < slug.length; i++) sum += slug.charCodeAt(i);
  return String(sum % 16);
}

// Module-level caches so navigating back to Arena or re-opening a bucket is instant
let cachedIndex = null;
let cachedIndexPromise = null;
let cachedCfIndex = null;
let cachedCfIndexPromise = null;
const detailBucketCache = new Map();

function loadArenaIndex() {
  if (cachedIndex) return Promise.resolve(cachedIndex);
  if (cachedIndexPromise) return cachedIndexPromise;
  cachedIndexPromise = fetch('/data/arena-index.json')
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (data && Array.isArray(data.questions)) {
        cachedIndex = data;
      }
      return cachedIndex;
    })
    .catch(() => null)
    .finally(() => { cachedIndexPromise = null; });
  return cachedIndexPromise;
}

function loadCodeforcesIndex() {
  if (cachedCfIndex) return Promise.resolve(cachedCfIndex);
  if (cachedCfIndexPromise) return cachedCfIndexPromise;
  cachedCfIndexPromise = fetch('/data/arena-cf-index.json')
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (data && Array.isArray(data.questions)) {
        cachedCfIndex = data;
      }
      return cachedCfIndex;
    })
    .catch(() => null)
    .finally(() => { cachedCfIndexPromise = null; });
  return cachedCfIndexPromise;
}

async function loadQuestionDetail(slug) {
  const b = getBucketForSlug(slug);
  if (detailBucketCache.has(b)) {
    return detailBucketCache.get(b)?.[slug] || null;
  }
  try {
    const res = await fetch(`/data/arena-details/${b}.json`);
    if (!res.ok) return null;
    const payload = await res.json();
    detailBucketCache.set(b, payload);
    return payload?.[slug] || null;
  } catch {
    return null;
  }
}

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

function ArenaPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const navigate = useNavigate();
  const location = useLocation();
  const { slug: routeSlug } = useParams();
  const isBlankIdeRoute = location.pathname === '/arena/ide';
  const showIDE = isBlankIdeRoute || Boolean(routeSlug);
  const { isAuthenticated, user } = useAuth();
  const [topicFilter, setTopicFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [diffFilter, setDiffFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [companyFilter, setCompanyFilter] = useState('All');
  const [companySearch, setCompanySearch] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('number'); // 'number' | 'diff' | 'title' | 'company'
  const [sortDir, setSortDir] = useState('asc'); // ascending default
  const [showFilters, setShowFilters] = useState(false);
  const [showCompanies, setShowCompanies] = useState(false);
  const [showAllCompanies, setShowAllCompanies] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openingId, setOpeningId] = useState(null);
  const bounceRef = useRef(null);
  const loadMoreRef = useRef(null);

  const [importedData, setImportedData] = useState(() => cachedIndex);
  const [cfData, setCfData] = useState(() => cachedCfIndex);
  const [loadingBank, setLoadingBank] = useState(() => !cachedIndex);

  useEffect(() => {
    if (cachedIndex) return;
    let alive = true;
    loadArenaIndex().then(data => {
      if (!alive) return;
      if (data) setImportedData(data);
      setLoadingBank(false);
    });
    return () => { alive = false; };
  }, []);

  // Load Codeforces index seamlessly after initial index (so `1L, 1C, 1A` interleave cleanly in `All`)
  useEffect(() => {
    if (cachedCfIndex) return;
    let alive = true;
    const kick = () => {
      loadCodeforcesIndex().then(data => {
        if (!alive) return;
        if (data) setCfData(data);
      });
    };
    const needNow = platformFilter === 'Codeforces' || (routeSlug && routeSlug.toLowerCase().startsWith('cf-'));
    if (needNow) {
      setLoadingBank(true);
      loadCodeforcesIndex().then(data => {
        if (!alive) return;
        if (data) setCfData(data);
        setLoadingBank(false);
      });
      return () => { alive = false; };
    }
    const timer = setTimeout(kick, 400);
    return () => { alive = false; clearTimeout(timer); };
  }, [platformFilter, routeSlug]);

  const allQuestions = useMemo(() => {
    const extra = Array.isArray(importedData?.questions) ? importedData.questions : [];
    const extraBySlug = new Map();
    for (const item of extra) {
      const k = String(item.s || '').toLowerCase();
      if (k) extraBySlug.set(k, item);
    }

    const curated = ARENA_QUESTIONS.map(q => {
      const slugKey = String(q.slug || '').toLowerCase();
      const matched = slugKey ? extraBySlug.get(slugKey) : null;
      const mergedCompanies = [];
      const seenComp = new Set();
      const addComp = (name) => {
        const clean = String(name || '').trim();
        if (!clean) return;
        const lk = clean.toLowerCase();
        if (seenComp.has(lk)) return;
        seenComp.add(lk);
        mergedCompanies.push(clean);
      };
      (matched?.c || []).forEach(addComp);
      (q.companies || []).forEach(addComp);
      return {
        ...q,
        companies: mergedCompanies,
        rating: Number(matched?.r || q.rating || 0),
        ratingEstimated: Boolean(matched?.re),
        isCurated: true,
        isLc: Boolean(q.slug),
        platform: (q.platform || 'leetcode').toLowerCase(),
      };
    });
    const curatedSlugs = new Set(curated.map(q => String(q.slug || '').toLowerCase()));
    const mapped = extra
      .filter(item => !curatedSlugs.has(String(item.s || '').toLowerCase()))
      .map(item => ({
        id: item.id,
        number: item.n,
        title: item.t,
        slug: item.s,
        diff: item.d,
        topic: item.tp,
        tags: item.tg || [item.tp],
        companies: item.c || [],
        rating: Number(item.r || 0),
        ratingEstimated: Boolean(item.re),
        isLc: item.lc === 1,
        platform: item.pf || 'leetcode',
        isCurated: false,
        externalUrl: item.u || (item.lc === 1 ? `https://leetcode.com/problems/${item.s}/` : null),
      }));
    const cfMapped = Array.isArray(cfData?.questions)
      ? cfData.questions.map(item => ({
        id: item.id,
        number: item.ci ?? item.n,
        contestId: item.ci ?? item.n,
        problemIndex: item.ix || '',
        title: String(item.t || '').replace(/^\d+[A-Z]+\d*\.\s*/i, ''),
        slug: item.s,
        diff: item.d,
        topic: item.tp,
        tags: item.tg || ['Codeforces'],
        companies: [],
        isLc: false,
        platform: 'codeforces',
        rating: Number(item.r || 0),
        ratingEstimated: Boolean(item.re),
        externalUrl: item.u || null,
        isCurated: false,
      }))
      : [];
    return [...curated, ...mapped, ...cfMapped];
  }, [importedData, cfData]);

  const allCompanies = useMemo(() => {
    const counts = new Map();
    const displayNames = new Map();
    for (const q of allQuestions) {
      if (!Array.isArray(q.companies) || q.companies.length === 0) continue;
      for (const raw of q.companies) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!displayNames.has(key)) displayNames.set(key, clean);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => (b[1] - a[1]) || displayNames.get(a[0]).localeCompare(displayNames.get(b[0])))
      .map(([key]) => displayNames.get(key));
  }, [allQuestions]);

  const visibleCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    let list;
    if (q) {
      list = allCompanies.filter(c => c.toLowerCase().includes(q));
    } else if (showAllCompanies) {
      list = allCompanies;
    } else {
      list = allCompanies.slice(0, 60);
    }
    if (companyFilter !== 'All' && !list.some(c => c.toLowerCase() === companyFilter.toLowerCase())) {
      list = [companyFilter, ...list];
    }
    return ['All', ...list];
  }, [allCompanies, companySearch, showAllCompanies, companyFilter]);

  const [selected, setSelected] = useState(() => {
    const savedId = sessionStorage.getItem('algomind_arena_selected_id');
    if (savedId === 'blank') return null;
    if (savedId && (savedId.startsWith('custom-') || savedId.startsWith('imaira-'))) {
      try {
        const customRaw = sessionStorage.getItem('algomind_arena_custom_question');
        if (customRaw) {
          const parsed = JSON.parse(customRaw);
          if (parsed && String(parsed.id) === savedId) return parsed;
        }
      } catch { }
    }
    if (savedId) {
      const q = ARENA_QUESTIONS.find(item => String(item.id) === String(savedId));
      if (q) return q;
    }
    return null;
  });

  // Selected question (synchronized with /arena/:slug and /arena/ide routes)

  // 60fps GPU rubber-band bounce at the bottom of the Arena page
  useEffect(() => {
    let pull = 0;
    let resetTimer = null;
    let touchStartY = null;

    const applyTransform = (offset, spring = false) => {
      const el = bounceRef.current;
      if (!el) return;
      el.style.transition = spring
        ? 'transform 460ms cubic-bezier(0.22, 1.45, 0.36, 1)'
        : 'transform 80ms linear';
      el.style.transform = offset > 0 ? `translate3d(0, -${offset}px, 0)` : 'translate3d(0, 0, 0)';
    };

    const scheduleSpringBack = () => {
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        pull = 0;
        applyTransform(0, true);
      }, 90);
    };

    const isAtBottom = () => {
      const doc = document.documentElement;
      const scrollY = window.scrollY || doc.scrollTop || 0;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      return maxScroll > 0 && scrollY >= maxScroll - 2;
    };

    const onWheel = (e) => {
      if (e.deltaY > 0 && isAtBottom()) {
        // Rubber-band damping capped at 44px
        const step = Math.min(18, e.deltaY * 0.16);
        pull = Math.min(44, pull + step * (1 - pull / 52));
        applyTransform(pull, false);
        scheduleSpringBack();
      } else if (pull > 0 && e.deltaY < 0) {
        pull = 0;
        applyTransform(0, true);
      }
    };

    const onTouchStart = (e) => {
      touchStartY = e.touches?.[0]?.clientY ?? null;
    };

    const onTouchMove = (e) => {
      if (touchStartY === null) return;
      const currentY = e.touches?.[0]?.clientY ?? touchStartY;
      const delta = touchStartY - currentY; // > 0 means pulling down to bottom
      if (delta > 0 && isAtBottom()) {
        pull = Math.min(48, Math.pow(delta, 0.78));
        applyTransform(pull, false);
      } else if (pull > 0 && delta <= 0) {
        pull = 0;
        applyTransform(0, true);
      }
    };

    const onTouchEnd = () => {
      touchStartY = null;
      if (pull > 0) {
        pull = 0;
        applyTransform(0, true);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      if (resetTimer) clearTimeout(resetTimer);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [showIDE]);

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
    sessionStorage.removeItem('algomind_arena_show_ide');
    if (val) {
      if (selected?.slug) navigate(`/arena/${selected.slug}`);
      else navigate('/arena/ide');
    } else {
      navigate('/arena');
    }
  };

  const handleSetSelected = (q) => {
    setSelected(q);
    if (!q) {
      sessionStorage.removeItem('algomind_arena_custom_question');
      sessionStorage.setItem('algomind_arena_selected_id', 'blank');
      return;
    }
    if (q?.id) {
      const idStr = String(q.id);
      if (idStr.startsWith('custom-') || idStr.startsWith('imaira-')) {
        try { sessionStorage.setItem('algomind_arena_custom_question', JSON.stringify(q)); } catch { }
      } else {
        sessionStorage.removeItem('algomind_arena_custom_question');
      }
      sessionStorage.setItem('algomind_arena_selected_id', idStr);
    }
  };

  // Sync selected question with URL route (/arena, /arena/ide, /arena/:slug)
  // Also handles Dashboard -> IDE handoff by pushing /arena/:slug on top of /arena
  // so browser Back from a question always returns to /arena (not the previous page).
  useEffect(() => {
    if (!showIDE) {
      if (sessionStorage.getItem('algomind_arena_show_ide') === 'true') {
        sessionStorage.removeItem('algomind_arena_show_ide');
        if (selected?.slug) {
          navigate(`/arena/${selected.slug}`);
        } else {
          navigate('/arena/ide');
        }
      }
      return;
    }

    if (isBlankIdeRoute) {
      if (selected !== null) setSelected(null);
      return;
    }

    if (routeSlug) {
      if (selected?.slug && selected.slug.toLowerCase() === routeSlug.toLowerCase()) {
        return;
      }
      const curated = ARENA_QUESTIONS.find(q => (q.slug || '').toLowerCase() === routeSlug.toLowerCase());
      if (curated) {
        handleSetSelected(curated);
        return;
      }
      try {
        const customRaw = sessionStorage.getItem('algomind_arena_custom_question');
        if (customRaw) {
          const parsed = JSON.parse(customRaw);
          if (parsed && String(parsed.slug || '').toLowerCase() === routeSlug.toLowerCase()) {
            setSelected(parsed);
            return;
          }
        }
      } catch { }

      // Lazy-load Codeforces problem on hard refresh of /arena/cf-...
      if (routeSlug.toLowerCase().startsWith('cf-')) {
        let alive = true;
        loadCodeforcesIndex().then((cfIdx) => {
          if (!alive) return;
          const meta = cfIdx?.questions?.find(item => item.s.toLowerCase() === routeSlug.toLowerCase());
          const cfUrl = meta?.u || `https://codeforces.com/problemset/problem/${routeSlug.replace(/^cf-/i, '').replace('-', '/')}`;
          const title = meta?.t || routeSlug.toUpperCase();
          handleSetSelected({
            id: `imaira-${routeSlug}`,
            number: meta?.ci ?? meta?.n ?? 'CF',
            contestId: meta?.ci ?? meta?.n,
            problemIndex: meta?.ix || '',
            title: String(title || '').replace(/^\d+[A-Z]+\d*\.\s*/i, ''),
            slug: routeSlug,
            diff: meta?.d || 'Medium',
            rating: Number(meta?.r || 0),
            ratingEstimated: Boolean(meta?.re),
            topic: meta?.tp || 'Arrays',
            tags: meta?.tg || ['Codeforces'],
            companies: [],
            externalUrl: cfUrl,
            platform: 'codeforces',
            statement: `Codeforces problem **${title}**${meta?.r ? ` (Rating: ${meta.r})` : ''}.\n\nOpen the official problem page on Codeforces for the full statement and sample tests, then write and test your stdin/stdout solution in this IDE.`,
            hints: [`Topics: ${(meta?.tg || ['Codeforces']).join(', ')}`],
            examples: [],
            constraints: [],
            starterCode: {
              python: `# ${title}\nimport sys\n\ndef solve():\n    data = sys.stdin.read().split()\n    # Write your solution here\n\nif __name__ == '__main__':\n    solve()\n`,
              cpp: `// ${title}\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your solution here\n    return 0;\n}\n`,
              java: `// ${title}\nimport java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        // Write your solution here\n    }\n}\n`,
              javascript: `// ${title}\n'use strict';\nconst fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);\n// Write your solution here\n`,
            },
            standardStarterCode: null,
            testCases: [{ id: 1, label: 'Case 1', paramName: 'stdin', inputValue: '', expectedOutput: '' }],
            tcCount: null,
            hasSuite: false,
            solution: {
              approach: meta?.tp || 'Approach',
              timeComplexity: 'See Codeforces',
              spaceComplexity: 'See Codeforces',
              explanation: `Open ${cfUrl} for the official statement, samples, and editorial.`,
            },
          });
        });
        return () => { alive = false; };
      }

      // Lazy-load from arena-index + detail shard on hard refresh of /arena/:slug
      let alive = true;
      Promise.all([loadArenaIndex(), loadQuestionDetail(routeSlug)]).then(([idxData, detail]) => {
        if (!alive) return;
        const meta = idxData?.questions?.find(item => item.s.toLowerCase() === routeSlug.toLowerCase());
        if (!meta && !detail) return;
        const title = meta?.t || routeSlug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const fullQ = {
          id: `imaira-${routeSlug}`,
          number: meta?.n ?? 'Ext',
          title,
          slug: routeSlug,
          diff: meta?.d || 'Medium',
          rating: Number(meta?.r || 0),
          ratingEstimated: Boolean(meta?.re),
          topic: meta?.tp || 'Arrays',
          tags: meta?.tg || [meta?.tp || 'Arrays'],
          companies: meta?.c || [],
          externalUrl: meta?.lc === 0 ? null : `https://leetcode.com/problems/${routeSlug}/`,
          platform: meta?.pf || 'leetcode',
          statement: detail?.st || title,
          hints: detail?.hi?.length
            ? detail.hi
            : detail?.kw?.length
              ? [`Key concepts: ${detail.kw.join(', ')}`]
              : ['Break the problem down into the smallest subcase and check constraints.'],
          examples: Array.isArray(detail?.ex) ? detail.ex : [],
          constraints: Array.isArray(detail?.co) ? detail.co : [],
          starterCode: detail?.starters || {
            python: detail?.py || `# ${title}\n# Write your solution below:\n`,
            cpp: `// ${title}\n// Write your solution below:\n`,
            java: `// ${title}\n// Write your solution below:\n`,
            javascript: `// ${title}\n// Write your solution below:\n`,
          },
          standardStarterCode: detail?.stdStarters || null,
          testCases: Array.isArray(detail?.tc) && detail.tc.length > 0
            ? detail.tc
            : [{ id: 1, label: 'Case 1', paramName: 'input', inputValue: '', expectedOutput: '' }],
          tcCount: detail?.tcCount || null,
          hasSuite: Boolean(detail?.hasSuite),
          solution: {
            approach: meta?.tp || 'Approach',
            timeComplexity: 'See notes',
            spaceComplexity: 'See notes',
            explanation: detail?.sol || 'Open on LeetCode or ask Milo for a step-by-step walkthrough.',
          },
        };
        handleSetSelected(fullQ);
      });
      return () => { alive = false; };
    }
  }, [showIDE, isBlankIdeRoute, routeSlug]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSolveQuestion = async (q) => {
    if (q.isCurated) {
      handleSetSelected(q);
      navigate(`/arena/${q.slug}`);
      return;
    }
    setOpeningId(q.id);
    try {
      if (q.platform === 'codeforces') {
        const cfUrl = q.externalUrl || `https://codeforces.com/problemset/problem/${String(q.slug).replace(/^cf-/, '').replace('-', '/')}`;
        const fullCf = {
          id: `imaira-${q.slug}`,
          number: q.number,
          contestId: q.contestId,
          problemIndex: q.problemIndex,
          title: q.title,
          slug: q.slug,
          diff: q.diff,
          rating: Number(q.rating || 0),
          ratingEstimated: Boolean(q.ratingEstimated),
          topic: q.topic,
          tags: q.tags,
          companies: [],
          externalUrl: cfUrl,
          platform: 'codeforces',
          statement: `Codeforces problem **${q.title}**${q.rating ? ` (Rating: ${q.rating})` : ''}.\n\nOpen the official problem page on Codeforces for the full statement and sample tests, then write and test your stdin/stdout solution in this IDE.`,
          hints: [`Topics: ${(q.tags || []).join(', ')}`],
          examples: [],
          constraints: [],
          starterCode: {
            python: `# ${q.title}\nimport sys\n\ndef solve():\n    data = sys.stdin.read().split()\n    # Write your solution here\n\nif __name__ == '__main__':\n    solve()\n`,
            cpp: `// ${q.title}\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your solution here\n    return 0;\n}\n`,
            java: `// ${q.title}\nimport java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        // Write your solution here\n    }\n}\n`,
            javascript: `// ${q.title}\n'use strict';\nconst fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);\n// Write your solution here\n`,
          },
          standardStarterCode: null,
          testCases: [{ id: 1, label: 'Case 1', paramName: 'stdin', inputValue: '', expectedOutput: '' }],
          tcCount: null,
          hasSuite: false,
          solution: {
            approach: q.topic,
            timeComplexity: 'See Codeforces',
            spaceComplexity: 'See Codeforces',
            explanation: `Open ${cfUrl} for the official statement, samples, and editorial.`,
          },
        };
        handleSetSelected(fullCf);
        navigate(`/arena/${q.slug}`);
        return;
      }
      const detail = await loadQuestionDetail(q.slug);
      const fullQ = {
        id: `imaira-${q.slug}`,
        number: q.number,
        title: q.title,
        slug: q.slug,
        diff: q.diff,
        rating: Number(q.rating || 0),
        ratingEstimated: Boolean(q.ratingEstimated),
        topic: q.topic,
        tags: q.tags,
        companies: q.companies,
        externalUrl: q.isLc ? `https://leetcode.com/problems/${q.slug}/` : null,
        platform: q.platform || 'leetcode',
        statement: detail?.st || q.title,
        hints: detail?.hi?.length
          ? detail.hi
          : detail?.kw?.length
            ? [`Key concepts: ${detail.kw.join(', ')}`]
            : ['Break the problem down into the smallest subcase and check constraints.'],
        examples: Array.isArray(detail?.ex) ? detail.ex : [],
        constraints: Array.isArray(detail?.co) ? detail.co : [],
        starterCode: detail?.starters || {
          python: detail?.py || `# ${q.title}\n# Write your solution below:\n`,
          cpp: `// ${q.title}\n// Write your solution below:\n`,
          java: `// ${q.title}\n// Write your solution below:\n`,
          javascript: `// ${q.title}\n// Write your solution below:\n`,
        },
        standardStarterCode: detail?.stdStarters || null,
        testCases: Array.isArray(detail?.tc) && detail.tc.length > 0
          ? detail.tc
          : [{ id: 1, label: 'Case 1', paramName: 'input', inputValue: '', expectedOutput: '' }],
        tcCount: detail?.tcCount || null,
        hasSuite: Boolean(detail?.hasSuite),
        solution: {
          approach: q.topic,
          timeComplexity: 'See notes',
          spaceComplexity: 'See notes',
          explanation: detail?.sol || 'Open on LeetCode or ask Milo for a step-by-step walkthrough.',
        },
      };
      handleSetSelected(fullQ);
      navigate(`/arena/${q.slug}`);
    } finally {
      setOpeningId(null);
    }
  };

  const handleSortClick = (field) => {
    if (sortBy === field) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
    setVisibleCount(PAGE_SIZE);
  };

  // Load solved slugs from local cache first; refresh once per 10-min TTL
  useEffect(() => {
    const localDone = (() => {
      try { return JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]'); } catch { return []; }
    })();

    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch { }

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
        } catch { }
      })
      .catch(() => { });
  }, [isAuthenticated, cacheKey]);

  // Update thin green ticks silently when background extension sync records new slugs
  useEffect(() => {
    const onSolvedUpdated = (e) => {
      const nextSlugs = Array.isArray(e?.detail?.slugs) ? e.detail.slugs : [];
      if (nextSlugs.length === 0) return;
      setSolvedSlugs(prev => {
        const merged = new Set(prev);
        nextSlugs.forEach(s => merged.add(String(s).toLowerCase()));
        return merged;
      });
    };
    window.addEventListener('algomind:solved-updated', onSolvedUpdated);
    return () => window.removeEventListener('algomind:solved-updated', onSolvedUpdated);
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [topicFilter, typeFilter, diffFilter, platformFilter, companyFilter, search, sortBy, sortDir]);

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

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const companyLower = companyFilter.trim().toLowerCase();
    const list = allQuestions.filter(q => {
      const matchTopic = matchesTopic(q, topicFilter);
      const matchType = matchesQuestionType(q, typeFilter);
      const matchDiff = diffFilter === 'All' || q.diff === diffFilter;
      const matchPlatform = platformFilter === 'All' || String(q.platform || 'leetcode').toLowerCase() === platformFilter.toLowerCase();
      const matchCompany = companyFilter === 'All' || (Array.isArray(q.companies) && q.companies.some(c => String(c || '').trim().toLowerCase() === companyLower));
      const code = formatProblemCode(q).toLowerCase();
      const matchSearch = !qLower || q.title.toLowerCase().includes(qLower) || String(q.number).includes(qLower) || code === qLower || code.includes(qLower);
      return matchTopic && matchType && matchDiff && matchPlatform && matchCompany && matchSearch;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'elo') {
        const ra = Number(a.rating) || 0;
        const rb = Number(b.rating) || 0;
        if (ra === 0 && rb > 0) return 1;
        if (rb === 0 && ra > 0) return -1;
        if (ra !== rb) return (ra - rb) * dir;
      } else if (sortBy === 'diff') {
        const diffDelta = (DIFF_RANK[a.diff] || 0) - (DIFF_RANK[b.diff] || 0);
        if (diffDelta !== 0) return diffDelta * dir;
      } else if (sortBy === 'title') {
        const t = a.title.localeCompare(b.title);
        if (t !== 0) return t * dir;
      } else if (sortBy === 'company') {
        if (companyFilter !== 'All') {
          const ia = (a.companies || []).findIndex(c => String(c || '').trim().toLowerCase() === companyLower);
          const ib = (b.companies || []).findIndex(c => String(c || '').trim().toLowerCase() === companyLower);
          const ra = ia >= 0 ? ia : 9999;
          const rb = ib >= 0 ? ib : 9999;
          if (ra !== rb) return (ra - rb) * dir;
        } else {
          const lenDelta = (b.companies?.length || 0) - (a.companies?.length || 0);
          if (lenDelta !== 0) return lenDelta * dir;
        }
      }
      const numDelta = (Number(a.number) || 0) - (Number(b.number) || 0);
      if (numDelta !== 0) return numDelta * dir;
      const pa = PLATFORM_ORDER[String(a.platform || 'leetcode').toLowerCase()] ?? 9;
      const pb = PLATFORM_ORDER[String(b.platform || 'leetcode').toLowerCase()] ?? 9;
      if (pa !== pb) return (pa - pb) * dir;
      if (a.platform === 'codeforces' && b.platform === 'codeforces') {
        return compareCfIndex(a.problemIndex, b.problemIndex) * dir;
      }
      return 0;
    });
  }, [allQuestions, topicFilter, typeFilter, diffFilter, platformFilter, companyFilter, search, sortBy, sortDir]);

  const pageItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  // Seamless infinite scroll: auto-load next batch of 50 as user scrolls near bottom
  useEffect(() => {
    if (!hasMore || showIDE) return;
    const target = loadMoreRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount(prev => Math.min(filtered.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, filtered.length, showIDE, visibleCount]);

  const hasAnyFilter =
    topicFilter !== 'All' ||
    typeFilter !== 'All' ||
    diffFilter !== 'All' ||
    platformFilter !== 'All' ||
    companyFilter !== 'All' ||
    search.trim().length > 0;
  const clearAllFilters = () => {
    setTopicFilter('All');
    setTypeFilter('All');
    setDiffFilter('All');
    setPlatformFilter('All');
    setCompanyFilter('All');
    setCompanySearch('');
    setSearch('');
  };

  if (showIDE) {
    return (
      <ArenaIDE
        key={selected ? selected.id : 'blank-ide'}
        theme={theme}
        toggleTheme={toggleTheme}
        selected={selected}
        setSelected={handleSetSelected}
        setShowIDE={handleSetShowIDE}
      />
    );
  }

  const listAnimKey = `${sortBy}-${sortDir}-${topicFilter}-${typeFilter}-${diffFilter}-${platformFilter}-${companyFilter}`;

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div
        ref={bounceRef}
        className="w-full space-y-6 pb-16"
        style={{ willChange: 'transform', overscrollBehaviorY: 'contain' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: border }}>
          <div>
            <h1
              className="font-headline font-bold tracking-tight !text-[26px] !leading-[1.2]"
              style={{ color: textPri }}
            >
              Arena
            </h1>
            <p className="text-xs mt-2" style={{ color: textSec }}>
              {loadingBank
                ? 'Loading question bank...'
                : `${allQuestions.length.toLocaleString()} problems ready · practice or open a blank workspace.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => { handleSetSelected(null); navigate('/arena/ide'); }}
            className="plan-btn-flow h-10 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer shrink-0"
            style={{ background: btnBg, color: btnFg, border: btnBorder }}
          >
            <span className="material-symbols-outlined !text-[16px]">code</span>
            <span>Open IDE</span>
          </button>
        </div>

        {/* Filter & Sort Bar */}
        <div className="space-y-4">
          <div
            className="rounded-2xl p-2 flex flex-wrap items-center gap-2"
            style={{ background: cardBg, border: `1px solid ${border}` }}
          >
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
                placeholder="Search questions..."
                className="w-full h-8 pl-10 pr-4 rounded-lg text-xs outline-none"
                style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className="h-8 rounded-lg inline-flex items-center overflow-hidden border"
                style={{ background: surfLow, borderColor: border }}
              >
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  aria-label="Sort questions by"
                  className="h-full pl-3 pr-2 text-xs font-medium bg-transparent outline-none cursor-pointer"
                  style={{ color: textPri }}
                >
                  <option value="number" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Sort by</option>
                  <option value="elo" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Elo</option>
                  <option value="diff" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Difficulty</option>
                  <option value="title" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Title</option>
                  <option value="company" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Company</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                  title={sortDir === 'asc' ? 'Ascending — click for descending' : 'Descending — click for ascending'}
                  className="h-full px-2 flex items-center justify-center border-l cursor-pointer hover:opacity-80"
                  style={{ borderColor: border, color: textPri }}
                >
                  <span
                    className="material-symbols-outlined !text-[16px] sort-arrow-icon"
                    style={{ transform: sortDir === 'desc' ? 'rotate(180deg)' : 'rotate(0deg)' }}
                  >
                    arrow_upward
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowCompanies(v => !v);
                  if (!showCompanies) setShowFilters(false);
                }}
                className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                style={
                  showCompanies || companyFilter !== 'All'
                    ? { background: btnBg, color: btnFg, border: btnBorder }
                    : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                }
              >
                <span className="material-symbols-outlined !text-[16px]">business</span>
                <span>{companyFilter !== 'All' ? companyFilter : 'By Company'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowFilters(v => !v);
                  if (!showFilters) setShowCompanies(false);
                }}
                className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                style={
                  showFilters || topicFilter !== 'All' || diffFilter !== 'All' || platformFilter !== 'All'
                    ? { background: btnBg, color: btnFg, border: btnBorder }
                    : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                }
              >
                <span className="material-symbols-outlined !text-[16px]">filter_list</span>
                <span>Filter</span>
              </button>
            </div>
          </div>

          {/* Dedicated By Company Panel (searchable across all 423+ companies) */}
          {showCompanies && (
            <div
              className="rounded-2xl p-4 space-y-4 arena-sort-row"
              style={{ background: cardBg, border: `1px solid ${border}` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: textSec }}>
                  By Company
                </span>
                <div className="flex items-center gap-2">
                  <input
                    value={companySearch}
                    onChange={e => setCompanySearch(e.target.value)}
                    placeholder="Filter companies..."
                    className="h-8 px-3 rounded-lg text-xs outline-none w-48"
                    style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
                  />
                  {companyFilter !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setCompanyFilter('All')}
                      className="text-[11px] font-medium cursor-pointer hover:opacity-80"
                      style={{ color: textSec }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {visibleCompanies.map(c => {
                  const active = companyFilter.toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        if (c === 'All' || active) {
                          setCompanyFilter('All');
                        } else {
                          setCompanyFilter(c);
                          if (platformFilter === 'Codeforces') {
                            setPlatformFilter('All');
                          }
                        }
                      }}
                      className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                      style={
                        active
                          ? { background: btnBg, color: btnFg, border: btnBorder }
                          : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                      }
                    >
                      {c}
                    </button>
                  );
                })}
                {!companySearch.trim() && allCompanies.length > 60 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCompanies(v => !v)}
                    className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                    style={{ background: 'transparent', color: textPri, border: `1px dashed ${border}` }}
                  >
                    {showAllCompanies ? 'Show less' : 'Show all'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Difficulty, Data Structures & Algorithms Panel */}
          {showFilters && (
            <div
              className="rounded-2xl p-4 space-y-4 arena-sort-row"
              style={{ background: cardBg, border: `1px solid ${border}` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] w-28 shrink-0" style={{ color: textSec }}>
                    Difficulty
                  </span>
                  {DIFFS.map(d => {
                    const active = diffFilter === d;
                    const ds = d !== 'All' ? getDiffStyle(d, isDark) : null;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiffFilter(d)}
                        className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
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
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: textSec }}
                  >
                    Reset all
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] w-28 shrink-0" style={{ color: textSec }}>
                  Question Type
                </span>
                {QUESTION_TYPES.map(qt => {
                  const active = typeFilter === qt;
                  return (
                    <button
                      key={qt}
                      type="button"
                      onClick={() => setTypeFilter(qt)}
                      className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                      style={
                        active
                          ? { background: btnBg, color: btnFg, border: btnBorder }
                          : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                      }
                    >
                      {qt}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] w-28 shrink-0" style={{ color: textSec }}>
                  Platform
                </span>
                {PLATFORMS.map(p => {
                  const active = platformFilter === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlatformFilter(p)}
                      className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                      style={
                        active
                          ? { background: btnBg, color: btnFg, border: btnBorder }
                          : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                      }
                    >
                      {p}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-start gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] w-28 shrink-0 pt-2" style={{ color: textSec }}>
                  Data Structures
                </span>
                <div className="flex-1 flex flex-wrap gap-2 min-w-[200px]">
                  <button
                    type="button"
                    onClick={() => setTopicFilter('All')}
                    className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                    style={
                      topicFilter === 'All'
                        ? { background: btnBg, color: btnFg, border: btnBorder }
                        : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                    }
                  >
                    All
                  </button>
                  {DATA_STRUCTURES.map(t => {
                    const active = topicFilter === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopicFilter(t)}
                        className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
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

              <div className="flex flex-wrap items-start gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] w-28 shrink-0 pt-2" style={{ color: textSec }}>
                  Algorithms
                </span>
                <div className="flex-1 flex flex-wrap gap-2 min-w-[200px]">
                  {ALGORITHMS.map(t => {
                    const active = topicFilter === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopicFilter(t)}
                        className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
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
            </div>
          )}
        </div>

        {/* Question List — borderless rows, paginated at 50 */}
        <div className="rounded-2xl overflow-hidden py-2" style={{ background: cardBg, border: `1px solid ${border}` }}>
          <div
            className="hidden sm:grid sm:grid-cols-[64px_minmax(0,1fr)_128px_88px_108px_136px] items-center gap-4 h-10 px-6 text-[11px] font-medium uppercase tracking-[0.06em]"
            style={{ color: textSec }}
          >
            <span>#</span>
            <button
              type="button"
              onClick={() => handleSortClick('title')}
              className="flex items-center gap-1 text-left cursor-pointer hover:opacity-80"
              style={{ color: sortBy === 'title' ? textPri : textSec }}
            >
              <span>Problem</span>
              {sortBy === 'title' && (
                <span
                  className="material-symbols-outlined !text-[14px] sort-arrow-icon"
                  style={{ transform: sortDir === 'desc' ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  arrow_upward
                </span>
              )}
            </button>
            <span>Topic</span>
            <button
              type="button"
              onClick={() => handleSortClick('diff')}
              className="flex items-center gap-1 text-left cursor-pointer hover:opacity-80"
              style={{ color: sortBy === 'diff' ? textPri : textSec }}
            >
              <span>Difficulty</span>
              {sortBy === 'diff' && (
                <span
                  className="material-symbols-outlined !text-[14px] sort-arrow-icon"
                  style={{ transform: sortDir === 'desc' ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  arrow_upward
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSortClick('elo')}
              className="flex items-center gap-1 text-left cursor-pointer hover:opacity-80"
              style={{ color: sortBy === 'elo' ? textPri : textSec }}
            >
              <span>Elo</span>
              {sortBy === 'elo' && (
                <span
                  className="material-symbols-outlined !text-[14px] sort-arrow-icon"
                  style={{ transform: sortDir === 'desc' ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  arrow_upward
                </span>
              )}
            </button>
            <span className="text-right">Action</span>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-16 px-6 space-y-4" style={{ color: textSec }}>
              <span className="material-symbols-outlined !text-[32px] opacity-60">search_off</span>
              <p className="text-[13px]">No problems match these filters.</p>
              <button
                type="button"
                onClick={clearAllFilters}
                className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-medium cursor-pointer"
                style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div key={listAnimKey} className="px-2 space-y-1">
              {pageItems.map((q, idx) => {
                const ds = getDiffStyle(q.diff, isDark);
                const solved = solvedSlugs.has(q.slug);
                const isOpening = openingId === q.id;
                return (
                  <div
                    key={q.id}
                    className="arena-sort-row grid grid-cols-1 sm:grid-cols-[64px_minmax(0,1fr)_128px_88px_108px_136px] items-center gap-4 px-4 py-3 rounded-xl transition-colors"
                    style={{ animationDelay: `${Math.min(idx % PAGE_SIZE, 10) * 14}ms` }}
                    onMouseEnter={e => {
                      e.currentTarget.style.background = isDark
                        ? 'rgba(255,255,255,0.035)'
                        : 'rgba(9,9,11,0.03)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <span className="hidden sm:block text-[11px] font-mono font-medium" style={{ color: textSec }}>
                      {formatProblemCode(q)}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-xs font-medium truncate" style={{ color: textPri }}>
                          {q.title}
                        </h3>
                        {solved && (
                          <svg
                            className="w-3.5 h-3.5 shrink-0"
                            viewBox="0 0 16 16"
                            fill="none"
                            aria-label="Solved"
                            title="Solved"
                          >
                            <path
                              d="M3 8.5L6.5 12L13 4.5"
                              stroke={okColor}
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </div>
                    </div>

                    <div className="text-xs truncate" style={{ color: textSec }}>
                      {q.topic}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-md"
                        style={{ background: ds.bg, color: ds.color, border: `1px solid ${ds.border}` }}
                      >
                        {q.diff}
                      </span>
                      {q.rating > 0 && (
                        <span
                          className="sm:hidden text-[11px] font-mono font-medium px-2 py-0.5 rounded-md"
                          style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                          title={q.ratingEstimated ? 'Estimated Elo' : 'Official Elo'}
                        >
                          {q.rating}
                        </span>
                      )}
                    </div>

                    <div
                      className="hidden sm:block text-[11px] font-mono font-medium"
                      style={{ color: q.rating > 0 ? textPri : textSec }}
                      title={q.rating > 0 ? (q.ratingEstimated ? 'Estimated Elo' : 'Official Elo') : 'Unrated'}
                    >
                      {q.rating > 0 ? q.rating : '—'}
                    </div>

                    <div className="flex items-center sm:justify-end gap-2">
                      <button
                        type="button"
                        disabled={isOpening}
                        onClick={() => handleSolveQuestion(q)}
                        className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                        style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                      >
                        {isOpening ? 'Opening...' : 'Solve'}
                      </button>
                      {q.slug && q.isLc && (
                        <a
                          href={`https://leetcode.com/problems/${q.slug}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="plan-btn-flow h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                          style={{
                            background: isDark ? 'rgba(255, 161, 22, 0.14)' : 'rgba(245, 158, 11, 0.12)',
                            color: isDark ? '#FBBF24' : '#B45309',
                            border: isDark ? '1px solid rgba(255, 161, 22, 0.36)' : '1px solid rgba(217, 119, 6, 0.34)',
                          }}
                          title="Open on LeetCode"
                        >
                          <span>LC</span>
                          <span className="material-symbols-outlined !text-[14px]">open_in_new</span>
                        </a>
                      )}
                      {q.platform === 'codeforces' && (q.externalUrl || (q.contestId && q.problemIndex)) && (
                        <a
                          href={q.externalUrl || `https://codeforces.com/problemset/problem/${q.contestId}/${q.problemIndex}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="plan-btn-flow h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                          style={{
                            background: isDark ? 'rgba(59, 130, 246, 0.14)' : 'rgba(37, 99, 235, 0.10)',
                            color: isDark ? '#60A5FA' : '#1D4ED8',
                            border: isDark ? '1px solid rgba(59, 130, 246, 0.36)' : '1px solid rgba(37, 99, 235, 0.30)',
                          }}
                          title="Solve on Codeforces"
                        >
                          <span>CF</span>
                          <span className="material-symbols-outlined !text-[14px]">open_in_new</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Infinite scroll sentinel & subtle status */}
          {filtered.length > 0 && (
            <div ref={loadMoreRef} className="px-6 py-4 flex items-center justify-center">
              <span className="text-[11px] font-mono" style={{ color: textSec }}>
                {hasMore
                  ? `Showing ${pageItems.length.toLocaleString()} of ${filtered.length.toLocaleString()} — scroll for more`
                  : `All ${filtered.length.toLocaleString()} problems loaded`}
              </span>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default ArenaPage;
