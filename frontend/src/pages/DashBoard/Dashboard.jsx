import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

import Sidebar from '../../components/Sidebar.jsx';
import Header from '../../components/Header.jsx';
import ChatDrawer from '../../components/chat/ChatDrawer.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import { ARENA_QUESTIONS } from '../../data/arenaQuestions.js';

/* ── Curated LeetCode problems per topic slug ─────────────────────── */
const TOPIC_PROBLEMS = {
  'array': [
    { title: 'Two Sum', difficulty: 'easy', url: 'https://leetcode.com/problems/two-sum/', platform: 'leetcode' },
    { title: 'Best Time to Buy and Sell Stock', difficulty: 'easy', url: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/', platform: 'leetcode' },
    { title: 'Container With Most Water', difficulty: 'medium', url: 'https://leetcode.com/problems/container-with-most-water/', platform: 'leetcode' },
  ],
  'arrays': [
    { title: 'Two Sum', difficulty: 'easy', url: 'https://leetcode.com/problems/two-sum/', platform: 'leetcode' },
    { title: 'Maximum Subarray', difficulty: 'medium', url: 'https://leetcode.com/problems/maximum-subarray/', platform: 'leetcode' },
    { title: 'Product of Array Except Self', difficulty: 'medium', url: 'https://leetcode.com/problems/product-of-array-except-self/', platform: 'leetcode' },
  ],
  'string': [
    { title: 'Valid Anagram', difficulty: 'easy', url: 'https://leetcode.com/problems/valid-anagram/', platform: 'leetcode' },
    { title: 'Longest Substring Without Repeating Characters', difficulty: 'medium', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', platform: 'leetcode' },
    { title: 'Longest Palindromic Substring', difficulty: 'medium', url: 'https://leetcode.com/problems/longest-palindromic-substring/', platform: 'leetcode' },
  ],
  'strings': [
    { title: 'Valid Anagram', difficulty: 'easy', url: 'https://leetcode.com/problems/valid-anagram/', platform: 'leetcode' },
    { title: 'Longest Substring Without Repeating Characters', difficulty: 'medium', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', platform: 'leetcode' },
    { title: 'Group Anagrams', difficulty: 'medium', url: 'https://leetcode.com/problems/group-anagrams/', platform: 'leetcode' },
  ],
  'dynamic-programming': [
    { title: 'Climbing Stairs', difficulty: 'easy', url: 'https://leetcode.com/problems/climbing-stairs/', platform: 'leetcode' },
    { title: 'Coin Change', difficulty: 'medium', url: 'https://leetcode.com/problems/coin-change/', platform: 'leetcode' },
    { title: 'Longest Common Subsequence', difficulty: 'medium', url: 'https://leetcode.com/problems/longest-common-subsequence/', platform: 'leetcode' },
  ],
  'dp': [
    { title: 'Climbing Stairs', difficulty: 'easy', url: 'https://leetcode.com/problems/climbing-stairs/', platform: 'leetcode' },
    { title: 'House Robber', difficulty: 'medium', url: 'https://leetcode.com/problems/house-robber/', platform: 'leetcode' },
    { title: 'Unique Paths', difficulty: 'medium', url: 'https://leetcode.com/problems/unique-paths/', platform: 'leetcode' },
  ],
  'graph': [
    { title: 'Number of Islands', difficulty: 'medium', url: 'https://leetcode.com/problems/number-of-islands/', platform: 'leetcode' },
    { title: 'Clone Graph', difficulty: 'medium', url: 'https://leetcode.com/problems/clone-graph/', platform: 'leetcode' },
    { title: 'Course Schedule', difficulty: 'medium', url: 'https://leetcode.com/problems/course-schedule/', platform: 'leetcode' },
  ],
  'graphs': [
    { title: 'Number of Islands', difficulty: 'medium', url: 'https://leetcode.com/problems/number-of-islands/', platform: 'leetcode' },
    { title: 'Course Schedule', difficulty: 'medium', url: 'https://leetcode.com/problems/course-schedule/', platform: 'leetcode' },
    { title: 'Pacific Atlantic Water Flow', difficulty: 'medium', url: 'https://leetcode.com/problems/pacific-atlantic-water-flow/', platform: 'leetcode' },
  ],
  'tree': [
    { title: 'Maximum Depth of Binary Tree', difficulty: 'easy', url: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/', platform: 'leetcode' },
    { title: 'Invert Binary Tree', difficulty: 'easy', url: 'https://leetcode.com/problems/invert-binary-tree/', platform: 'leetcode' },
    { title: 'Binary Tree Level Order Traversal', difficulty: 'medium', url: 'https://leetcode.com/problems/binary-tree-level-order-traversal/', platform: 'leetcode' },
  ],
  'trees': [
    { title: 'Maximum Depth of Binary Tree', difficulty: 'easy', url: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/', platform: 'leetcode' },
    { title: 'Lowest Common Ancestor of BST', difficulty: 'medium', url: 'https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/', platform: 'leetcode' },
    { title: 'Construct Binary Tree from Preorder and Inorder', difficulty: 'medium', url: 'https://leetcode.com/problems/construct-binary-tree-from-preorder-and-inorder-traversal/', platform: 'leetcode' },
  ],
  'linked-list': [
    { title: 'Reverse Linked List', difficulty: 'easy', url: 'https://leetcode.com/problems/reverse-linked-list/', platform: 'leetcode' },
    { title: 'Merge Two Sorted Lists', difficulty: 'easy', url: 'https://leetcode.com/problems/merge-two-sorted-lists/', platform: 'leetcode' },
    { title: 'Linked List Cycle', difficulty: 'easy', url: 'https://leetcode.com/problems/linked-list-cycle/', platform: 'leetcode' },
  ],
  'hash-table': [
    { title: 'Two Sum', difficulty: 'easy', url: 'https://leetcode.com/problems/two-sum/', platform: 'leetcode' },
    { title: 'Group Anagrams', difficulty: 'medium', url: 'https://leetcode.com/problems/group-anagrams/', platform: 'leetcode' },
    { title: 'Top K Frequent Elements', difficulty: 'medium', url: 'https://leetcode.com/problems/top-k-frequent-elements/', platform: 'leetcode' },
  ],
  'binary-search': [
    { title: 'Binary Search', difficulty: 'easy', url: 'https://leetcode.com/problems/binary-search/', platform: 'leetcode' },
    { title: 'Search in Rotated Sorted Array', difficulty: 'medium', url: 'https://leetcode.com/problems/search-in-rotated-sorted-array/', platform: 'leetcode' },
    { title: 'Find Minimum in Rotated Sorted Array', difficulty: 'medium', url: 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/', platform: 'leetcode' },
  ],
  'stack': [
    { title: 'Valid Parentheses', difficulty: 'easy', url: 'https://leetcode.com/problems/valid-parentheses/', platform: 'leetcode' },
    { title: 'Min Stack', difficulty: 'medium', url: 'https://leetcode.com/problems/min-stack/', platform: 'leetcode' },
    { title: 'Daily Temperatures', difficulty: 'medium', url: 'https://leetcode.com/problems/daily-temperatures/', platform: 'leetcode' },
  ],
  'queue': [
    { title: 'Implement Queue using Stacks', difficulty: 'easy', url: 'https://leetcode.com/problems/implement-queue-using-stacks/', platform: 'leetcode' },
    { title: 'Design Circular Queue', difficulty: 'medium', url: 'https://leetcode.com/problems/design-circular-queue/', platform: 'leetcode' },
    { title: 'Sliding Window Maximum', difficulty: 'hard', url: 'https://leetcode.com/problems/sliding-window-maximum/', platform: 'leetcode' },
  ],
  'sorting': [
    { title: 'Sort Colors', difficulty: 'medium', url: 'https://leetcode.com/problems/sort-colors/', platform: 'leetcode' },
    { title: 'Merge Intervals', difficulty: 'medium', url: 'https://leetcode.com/problems/merge-intervals/', platform: 'leetcode' },
    { title: 'Kth Largest Element in an Array', difficulty: 'medium', url: 'https://leetcode.com/problems/kth-largest-element-in-an-array/', platform: 'leetcode' },
  ],
  'greedy': [
    { title: 'Jump Game', difficulty: 'medium', url: 'https://leetcode.com/problems/jump-game/', platform: 'leetcode' },
    { title: 'Gas Station', difficulty: 'medium', url: 'https://leetcode.com/problems/gas-station/', platform: 'leetcode' },
    { title: 'Task Scheduler', difficulty: 'medium', url: 'https://leetcode.com/problems/task-scheduler/', platform: 'leetcode' },
  ],
  'backtracking': [
    { title: 'Subsets', difficulty: 'medium', url: 'https://leetcode.com/problems/subsets/', platform: 'leetcode' },
    { title: 'Permutations', difficulty: 'medium', url: 'https://leetcode.com/problems/permutations/', platform: 'leetcode' },
    { title: 'Combination Sum', difficulty: 'medium', url: 'https://leetcode.com/problems/combination-sum/', platform: 'leetcode' },
  ],
  'heap': [
    { title: 'Kth Largest Element in a Stream', difficulty: 'easy', url: 'https://leetcode.com/problems/kth-largest-element-in-a-stream/', platform: 'leetcode' },
    { title: 'Find Median from Data Stream', difficulty: 'hard', url: 'https://leetcode.com/problems/find-median-from-data-stream/', platform: 'leetcode' },
    { title: 'Top K Frequent Elements', difficulty: 'medium', url: 'https://leetcode.com/problems/top-k-frequent-elements/', platform: 'leetcode' },
  ],
  'trie': [
    { title: 'Implement Trie (Prefix Tree)', difficulty: 'medium', url: 'https://leetcode.com/problems/implement-trie-prefix-tree/', platform: 'leetcode' },
    { title: 'Word Search II', difficulty: 'hard', url: 'https://leetcode.com/problems/word-search-ii/', platform: 'leetcode' },
    { title: 'Design Add and Search Words Data Structure', difficulty: 'medium', url: 'https://leetcode.com/problems/design-add-and-search-words-data-structure/', platform: 'leetcode' },
  ],
  'sliding-window': [
    { title: 'Longest Substring Without Repeating Characters', difficulty: 'medium', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', platform: 'leetcode' },
    { title: 'Minimum Window Substring', difficulty: 'hard', url: 'https://leetcode.com/problems/minimum-window-substring/', platform: 'leetcode' },
    { title: 'Sliding Window Maximum', difficulty: 'hard', url: 'https://leetcode.com/problems/sliding-window-maximum/', platform: 'leetcode' },
  ],
  'two-pointers': [
    { title: '3Sum', difficulty: 'medium', url: 'https://leetcode.com/problems/3sum/', platform: 'leetcode' },
    { title: 'Container With Most Water', difficulty: 'medium', url: 'https://leetcode.com/problems/container-with-most-water/', platform: 'leetcode' },
    { title: 'Trapping Rain Water', difficulty: 'hard', url: 'https://leetcode.com/problems/trapping-rain-water/', platform: 'leetcode' },
  ],
  'recursion': [
    { title: 'Climbing Stairs', difficulty: 'easy', url: 'https://leetcode.com/problems/climbing-stairs/', platform: 'leetcode' },
    { title: 'Flatten Nested List Iterator', difficulty: 'medium', url: 'https://leetcode.com/problems/flatten-nested-list-iterator/', platform: 'leetcode' },
    { title: 'Merge Sort', difficulty: 'medium', url: 'https://leetcode.com/problems/sort-an-array/', platform: 'leetcode' },
  ],
  'math': [
    { title: 'Palindrome Number', difficulty: 'easy', url: 'https://leetcode.com/problems/palindrome-number/', platform: 'leetcode' },
    { title: 'Reverse Integer', difficulty: 'medium', url: 'https://leetcode.com/problems/reverse-integer/', platform: 'leetcode' },
    { title: 'Pow(x, n)', difficulty: 'medium', url: 'https://leetcode.com/problems/powx-n/', platform: 'leetcode' },
  ],
  'bit-manipulation': [
    { title: 'Single Number', difficulty: 'easy', url: 'https://leetcode.com/problems/single-number/', platform: 'leetcode' },
    { title: 'Number of 1 Bits', difficulty: 'easy', url: 'https://leetcode.com/problems/number-of-1-bits/', platform: 'leetcode' },
    { title: 'Counting Bits', difficulty: 'easy', url: 'https://leetcode.com/problems/counting-bits/', platform: 'leetcode' },
  ],
  'matrix': [
    { title: 'Rotate Image', difficulty: 'medium', url: 'https://leetcode.com/problems/rotate-image/', platform: 'leetcode' },
    { title: 'Spiral Matrix', difficulty: 'medium', url: 'https://leetcode.com/problems/spiral-matrix/', platform: 'leetcode' },
    { title: 'Set Matrix Zeroes', difficulty: 'medium', url: 'https://leetcode.com/problems/set-matrix-zeroes/', platform: 'leetcode' },
  ],
  // Codeforces-style tags
  'implementation': [
    { title: 'Watermelon', difficulty: 'easy', url: 'https://codeforces.com/problemset/problem/4/A', platform: 'codeforces' },
    { title: 'Way Too Long Words', difficulty: 'easy', url: 'https://codeforces.com/problemset/problem/71/A', platform: 'codeforces' },
    { title: 'Anton and Danik', difficulty: 'easy', url: 'https://codeforces.com/problemset/problem/734/A', platform: 'codeforces' },
  ],
  'brute-force': [
    { title: 'Helpful Maths', difficulty: 'easy', url: 'https://codeforces.com/problemset/problem/339/A', platform: 'codeforces' },
    { title: 'Team', difficulty: 'easy', url: 'https://codeforces.com/problemset/problem/231/A', platform: 'codeforces' },
    { title: 'Next Round', difficulty: 'easy', url: 'https://codeforces.com/problemset/problem/158/A', platform: 'codeforces' },
  ],
  'expression-parsing': [
    { title: 'Basic Calculator', difficulty: 'hard', url: 'https://leetcode.com/problems/basic-calculator/', platform: 'leetcode' },
    { title: 'Basic Calculator II', difficulty: 'medium', url: 'https://leetcode.com/problems/basic-calculator-ii/', platform: 'leetcode' },
    { title: 'Evaluate Reverse Polish Notation', difficulty: 'medium', url: 'https://leetcode.com/problems/evaluate-reverse-polish-notation/', platform: 'leetcode' },
  ],
  'brainteaser': [
    { title: 'Nim Game', difficulty: 'easy', url: 'https://leetcode.com/problems/nim-game/', platform: 'leetcode' },
    { title: 'Bulb Switcher', difficulty: 'medium', url: 'https://leetcode.com/problems/bulb-switcher/', platform: 'leetcode' },
    { title: 'Flip Game II', difficulty: 'medium', url: 'https://leetcode.com/problems/flip-game-ii/', platform: 'leetcode' },
  ],
};

/* Get problems for a topic slug — tries exact match, then partial match */
function getProblemsForTopic(slug) {
  const clean = slug.toLowerCase().replace(/\s+/g, '-');
  if (TOPIC_PROBLEMS[clean]) return TOPIC_PROBLEMS[clean];
  // Partial match
  const key = Object.keys(TOPIC_PROBLEMS).find(k => clean.includes(k) || k.includes(clean));
  if (key) return TOPIC_PROBLEMS[key];
  // Fallback: link to LeetCode topic search
  return [{
    title: `Practice ${slug} problems`,
    difficulty: 'medium',
    url: `https://leetcode.com/tag/${clean}/`,
    platform: 'leetcode',
  }];
}

const DIFF_ICON = { easy: 'account_tree', medium: 'route', hard: 'psychology' };
const DIFF_COLOR = { easy: '#5FA885', medium: '#6366F1', hard: '#EF4444' };

function getTimeOfDayGreeting(username) {
  let displayName = 'User';
  if (username) {
    const raw = username.split('_')[0].split('.')[0];
    displayName = raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  const hour = new Date().getHours();

  if (hour >= 23 || hour < 5) {
    return {
      title: `Still up, ${displayName}?`,
      quote: 'The world sleeps. Engineers like you use the quiet to get ahead.',
    };
  }
  if (hour >= 5 && hour < 9) {
    return {
      title: `Early start, ${displayName}?`,
      quote: 'The morning is calm and clear. Perfect for tackling the hardest problem on your list.',
    };
  }
  if (hour >= 9 && hour < 12) {
    return {
      title: `Good morning, ${displayName}.`,
      quote: 'High focus, high momentum. Keep breaking down complex patterns into simple steps.',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      title: `Good afternoon, ${displayName}.`,
      quote: 'Stay sharp. One clean solution at a time — quality and invariant thinking over speed.',
    };
  }
  return {
    title: `Good evening, ${displayName}.`,
    quote: 'Wrap up your day with a solid win. Review edge cases and refine your algorithmic intuition.',
  };
}

/* Instant Frame-0 seed matching PlanViewPage's default Arrays & Prefix Sum topic (zero 615KB import) */
const DEFAULT_ARRAYS_PLAN = [
  {
    id: 'arr-1-a',
    topicId: 'arrays-1',
    title: 'Maximum Subarray',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'maximum-subarray',
    href: 'https://leetcode.com/problems/maximum-subarray/',
    platform: 'leetcode',
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-b',
    topicId: 'arrays-1',
    title: 'Product of Array Except Self',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'product-of-array-except-self',
    href: 'https://leetcode.com/problems/product-of-array-except-self/',
    platform: 'leetcode',
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-c',
    topicId: 'arrays-1',
    title: 'Subarray Sum Equals K',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'subarray-sum-equals-k',
    href: 'https://leetcode.com/problems/subarray-sum-equals-k/',
    platform: 'leetcode',
    isDone: false,
    isVerified: false,
  },
];

/* Extra same-topic problems when all 3 compulsory rows in the default Arrays topic are done */
const DEFAULT_ARRAYS_EXTRAS = [
  {
    id: 'arr-1-d',
    topicId: 'arrays-1',
    title: 'Rotate Array',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'rotate-array',
    href: 'https://leetcode.com/problems/rotate-array/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-e',
    topicId: 'arrays-1',
    title: 'Find Minimum in Rotated Sorted Array',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'find-minimum-in-rotated-sorted-array',
    href: 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-f',
    topicId: 'arrays-1',
    title: 'Best Time to Buy and Sell Stock',
    difficulty: 'easy',
    category: 'Arrays & Prefix Sum',
    slug: 'best-time-to-buy-and-sell-stock',
    href: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-g',
    topicId: 'arrays-1',
    title: 'Container With Most Water',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'container-with-most-water',
    href: 'https://leetcode.com/problems/container-with-most-water/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-h',
    topicId: 'arrays-1',
    title: 'Move Zeroes',
    difficulty: 'easy',
    category: 'Arrays & Prefix Sum',
    slug: 'move-zeroes',
    href: 'https://leetcode.com/problems/move-zeroes/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-i',
    topicId: 'arrays-1',
    title: 'Majority Element',
    difficulty: 'easy',
    category: 'Arrays & Prefix Sum',
    slug: 'majority-element',
    href: 'https://leetcode.com/problems/majority-element/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
  {
    id: 'arr-1-j',
    topicId: 'arrays-1',
    title: 'Find the Duplicate Number',
    difficulty: 'medium',
    category: 'Arrays & Prefix Sum',
    slug: 'find-the-duplicate-number',
    href: 'https://leetcode.com/problems/find-the-duplicate-number/',
    platform: 'leetcode',
    isOptional: true,
    isDone: false,
    isVerified: false,
  },
];

function getSameTopicExtras(topicId, topicName, existingTitlesLower, userId) {
  const extras = [];
  const seen = new Set(existingTitlesLower);

  const pushIfNew = (item) => {
    const key = String(item?.title || '').trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    extras.push(item);
  };

  try {
    const pool = JSON.parse(localStorage.getItem(`algomind_dashboard_topic_pool_${userId}`) || 'null');
    if (pool && Array.isArray(pool.rows) && (!topicId || pool.topicId === topicId)) {
      for (const r of pool.rows) {
        if (!r.isDone) pushIfNew(r);
      }
    }
  } catch { }

  if (topicId === 'arrays-1') {
    for (const r of DEFAULT_ARRAYS_EXTRAS) pushIfNew(r);
  }

  // Fallback to TOPIC_PROBLEMS curated problems matching the same topic name/slug
  const slugHint = String(topicId || topicName || '')
    .replace(/-\d+$/, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-');
  const curated = getProblemsForTopic(slugHint || 'arrays');
  for (const p of curated) {
    const pSlug = String(p.url || '').match(/leetcode\.com\/problems\/([^/?#]+)/i)?.[1]
      || String(p.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    pushIfNew({
      id: `extra-${topicId || 'topic'}-${pSlug}`,
      topicId: topicId || 'arrays-1',
      title: p.title,
      difficulty: (p.difficulty || 'medium').toLowerCase(),
      category: topicName || 'Arrays & Prefix Sum',
      slug: pSlug,
      href: p.url,
      platform: p.platform || 'leetcode',
      isOptional: true,
      isDone: false,
      isVerified: false,
    });
  }

  return extras;
}

function readPlanSnapshotSync(userId) {
  // One-time clean reset so user can verify flip -> slide-down -> renumber animation
  try {
    if (!localStorage.getItem('algomind_plan_reset_anim_v1')) {
      localStorage.setItem('algomind_plan_reset_anim_v1', '1');
      localStorage.removeItem('algomind_completed_questions');
      localStorage.removeItem('algomind_just_completed');
      localStorage.removeItem('algomind_pending_solve');
      localStorage.removeItem(`algomind_dashboard_plan_cache_${userId}`);
      const pKey = `algomind_plan_v2_${userId}`;
      const saved = JSON.parse(localStorage.getItem(pKey) || 'null');
      if (saved) {
        localStorage.setItem(pKey, JSON.stringify({ ...saved, done: [], verified: [] }));
      }
      return DEFAULT_ARRAYS_PLAN;
    }
  } catch { }
  try {
    const snap = JSON.parse(localStorage.getItem(`algomind_dashboard_plan_cache_${userId}`) || 'null');
    if (Array.isArray(snap) && snap.length > 0) return snap;
  } catch { }
  try {
    const saved = JSON.parse(localStorage.getItem(`algomind_plan_v2_${userId}`) || 'null');
    if (saved) {
      const doneSet = new Set(saved.done ?? []);
      const verifiedSet = new Set(saved.verified ?? []);
      return DEFAULT_ARRAYS_PLAN.map((q) => ({
        ...q,
        isDone: doneSet.has(q.id) || verifiedSet.has(q.id),
        isVerified: verifiedSet.has(q.id),
      }));
    }
  } catch { }
  return DEFAULT_ARRAYS_PLAN;
}

function Dashboard({ theme, toggleTheme }) {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const isDark = theme === 'dark';
  const greeting = getTimeOfDayGreeting(user?.username);
  const userId = user?.id ?? 'guest';

  const cachedAnalytics = (() => {
    try { return JSON.parse(localStorage.getItem(`algomind_dash_analytics_${userId}`) || 'null'); } catch { return null; }
  })();

  const [chatFriend, setChatFriend] = useState(null);
  const [weakAreas, setWeakAreas] = useState(() => cachedAnalytics?.weakAreas ?? []);
  const [platforms, setPlatforms] = useState(() => cachedAnalytics?.platforms ?? []);
  const [summary, setSummary] = useState(() => cachedAnalytics?.summary ?? null);
  const [loading, setLoading] = useState(() => !cachedAnalytics);
  const [planQuestions, setPlanQuestions] = useState(() => readPlanSnapshotSync(userId));
  const [verifyingCheck, setVerifyingCheck] = useState(false);
  const [flippingKeys, setFlippingKeys] = useState(() => new Set());
  const [slidingDownKeys, setSlidingDownKeys] = useState(() => new Set());
  const [shiftingUpActive, setShiftingUpActive] = useState(false);
  const [heldTopOrderIds, setHeldTopOrderIds] = useState(null);
  const [suppressDoneKeys, setSuppressDoneKeys] = useState(() => new Set());
  const planModRef = useRef(null);
  const lastAutoCheckRef = useRef(0);
  const animTimerRef = useRef([]);
  const animPlayingRef = useRef(false);
  const planQuestionsRef = useRef(planQuestions);
  const completedKeysRef = useRef(null);
  const dailyQuestionRef = useRef(null);
  const [completedKeys, setCompletedKeys] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]'));
    } catch {
      return new Set();
    }
  });
  const [justCompletedKeys, setJustCompletedKeys] = useState(() => new Set());

  const loadPlanQuestions = (areas = weakAreas) => {
    // 0ms synchronous read from local snapshot cache (no 615KB PlanView chunk download)
    const snap = readPlanSnapshotSync(userId);
    setPlanQuestions(snap);
    const hasCustomQueue = (() => {
      try {
        const hasSnap = localStorage.getItem(`algomind_dashboard_plan_cache_${userId}`);
        const hasSaved = localStorage.getItem(`algomind_plan_v2_${userId}`);
        return Boolean(hasSaved && !hasSnap);
      } catch { return false; }
    })();
    if (hasCustomQueue) {
      import('../PlanView/PlanViewPage.jsx')
        .then((mod) => {
          planModRef.current = mod;
          const rows = mod.getDashboardPlanQuestions(userId, areas, 3);
          setPlanQuestions(rows);
          try { localStorage.setItem(`algomind_dashboard_plan_cache_${userId}`, JSON.stringify(rows)); } catch { }
        })
        .catch(() => { });
    }
  };

  useEffect(() => {
    loadPlanQuestions(weakAreas);
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const syncCompletedState = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]');
        setCompletedKeys(new Set(stored));
        const justDone = JSON.parse(localStorage.getItem('algomind_just_completed') || '[]');
        if (justDone.length > 0) {
          setJustCompletedKeys(new Set(justDone));
          localStorage.removeItem('algomind_just_completed');
          setTimeout(() => setJustCompletedKeys(new Set()), 1100);
        }
      } catch { }
      // Always re-read persistent PlanView progress when returning to Dashboard
      if (planModRef.current) {
        setPlanQuestions(planModRef.current.getDashboardPlanQuestions(userId, weakAreas, 3));
      }
    };

    syncCompletedState();
    const requestPendingAccepted = () => {
      try {
        window.postMessage({ type: 'ALGOMIND_CONSUME_PENDING_ACCEPTED' }, '*');
      } catch { }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncCompletedState();
        requestPendingAccepted();
        replayPendingAnimations();
        checkSolvedOnReturn(true);
      }
    };
    const onFocus = () => {
      syncCompletedState();
      requestPendingAccepted();
      replayPendingAnimations();
      checkSolvedOnReturn(true);
    };
    const onPlanUpdated = (e) => {
      if (Array.isArray(e?.detail?.snapshot) && e.detail.snapshot.length > 0) {
        setPlanQuestions(e.detail.snapshot);
      } else {
        setPlanQuestions(readPlanSnapshotSync(userId));
      }
    };
    const onStorage = (e) => {
      if (!e.key || e.key.startsWith('algomind_plan_v2_') || e.key.startsWith('algomind_dashboard_plan_cache_') || e.key === 'algomind_completed_questions') {
        syncCompletedState();
        setPlanQuestions(readPlanSnapshotSync(userId));
      }
    };
    const onExtensionMessage = (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || data.type !== 'ALGOMIND_SUBMISSION_ACCEPTED') return;
      // Optional practice-only sync: ignore challenge/assignment/exam scopes
      const src = String(data.source || '').toLowerCase();
      if (src === 'challenge' || src === 'assignment' || src === 'exam' || data.blockedInChallenge) return;
      const slug = normalizeKey(data.slug || urlToSlug(data.url));
      const title = normalizeKey(data.title);
      if (!slug && !title) return;
      applyAcceptedSolveFromExtension({
        slug,
        title,
        platform: data.platform || 'leetcode',
      });
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('algomind:plan-updated', onPlanUpdated);
    window.addEventListener('storage', onStorage);
    window.addEventListener('message', onExtensionMessage);
    // Pull queued extension events ONLY AFTER listener is attached, then replay pending animations
    requestPendingAccepted();
    replayPendingAnimations();
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('algomind:plan-updated', onPlanUpdated);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('message', onExtensionMessage);
      animTimerRef.current.forEach((id) => clearTimeout(id));
      animTimerRef.current = [];
    };
  }, [userId, weakAreas]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [analyticsData, weakData] = await Promise.allSettled([
          api.get('/analytics/dashboard/'),
          api.get('/analytics/weak-areas/'),
        ]);

        let nextPlatforms = platforms;
        let nextSummary = summary;
        let nextWeak = weakAreas;
        if (analyticsData.status === 'fulfilled') {
          nextPlatforms = analyticsData.value?.platforms ?? [];
          nextSummary = analyticsData.value?.summary ?? null;
          setPlatforms(nextPlatforms);
          setSummary(nextSummary);
        }
        if (weakData.status === 'fulfilled') {
          nextWeak = weakData.value?.weak_areas ?? [];
          setWeakAreas(nextWeak);
        }
        try {
          localStorage.setItem(
            `algomind_dash_analytics_${userId}`,
            JSON.stringify({
              platforms: nextPlatforms,
              summary: nextSummary,
              weakAreas: nextWeak,
              ts: Date.now(),
            })
          );
        } catch { }
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, [user?.streak, updateUser]);

  const handleOpenChat = (friend) => setChatFriend(friend);

  const topWeak = weakAreas.find(t => t.status === 'weak');
  const hasWeak = !!topWeak;

  /* Build recommended tasks from the top weak areas, with real LeetCode/CF links */
  const recommendedTasks = (() => {
    const weakTopics = weakAreas.filter(t => t.status === 'weak' || t.status === 'improving').slice(0, 3);
    if (weakTopics.length === 0) {
      // Default curated problems when no platforms connected
      return [
        { title: 'Two Sum', difficulty: 'easy', category: 'Arrays', icon: 'account_tree', iconColor: '#5FA885', diffColor: '#5FA885', href: 'https://leetcode.com/problems/two-sum/', platform: 'leetcode' },
        { title: 'Longest Substring Without Repeating Characters', difficulty: 'medium', category: 'Sliding Window', icon: 'route', iconColor: '#6366F1', diffColor: '#6366F1', href: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', platform: 'leetcode' },
        { title: 'Maximum Depth of Binary Tree', difficulty: 'easy', category: 'Trees', icon: 'account_tree', iconColor: '#5FA885', diffColor: '#5FA885', href: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/', platform: 'leetcode' },
      ];
    }
    // Pick one problem from each weak topic
    const tasks = [];
    for (const topic of weakTopics) {
      const probs = getProblemsForTopic(topic.topic_slug);
      if (probs.length > 0) {
        const p = probs[0];
        const diff = p.difficulty;
        tasks.push({
          title: p.title,
          difficulty: diff.charAt(0).toUpperCase() + diff.slice(1),
          category: topic.topic_name,
          icon: DIFF_ICON[diff] ?? 'code',
          iconColor: DIFF_COLOR[diff] ?? '#6366F1',
          diffColor: DIFF_COLOR[diff] ?? '#6366F1',
          href: p.url,
          platform: p.platform,
        });
      }
      if (tasks.length >= 3) break;
    }
    return tasks;
  })();

  const bg = isDark
    ? 'linear-gradient(160deg, #0E0E10 0%, #09090B 55%, #060607 100%)'
    : 'linear-gradient(160deg, #F4F4F6 0%, #EDEDEF 55%, #E7E7EA 100%)';
  const surface = isDark ? '#111113' : '#F5F5F7';
  const surfaceLo = isDark ? '#18181B' : '#E7E7EB';
  const border = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(9, 9, 11, 0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';

  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)';

  const priorityBg = isDark
    ? 'linear-gradient(135deg, #27272A 0%, #1B1B1F 34%, #121215 70%, #0B0B0D 100%)'
    : 'linear-gradient(135deg, #FFFFFF 0%, #F3F3F6 44%, #E8E8ED 100%)';

  /* Current target / milestone calculation (percentage out of nextTarget, e.g. 411/500 = 82%) */
  const totalSolved =
    summary?.total_problems_solved ??
    platforms.reduce((sum, p) => sum + (p.stats?.problems_solved ?? 0), 0);
  const milestones = [10, 25, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000];
  const nextTarget = milestones.find((m) => m > totalSolved) ?? totalSolved + 250;
  const progressPct = nextTarget > 0
    ? Math.min(100, Math.max(0, Math.round((totalSolved / nextTarget) * 100)))
    : 0;
  const remaining = Math.max(0, nextTarget - totalSolved);

  /* Helpers for matching Arena IDE problems & tracking completion */
  const normalizeKey = (str) => (str || '').trim().toLowerCase();
  const findArenaMatch = (title) => {
    const clean = normalizeKey(title);
    if (!clean) return null;
    return (
      ARENA_QUESTIONS.find((q) => normalizeKey(q.title) === clean) ||
      ARENA_QUESTIONS.find(
        (q) => normalizeKey(q.title).includes(clean) || clean.includes(normalizeKey(q.title))
      ) ||
      null
    );
  };

  const isQuestionDone = (itemOrTitle) => {
    if (typeof itemOrTitle === 'object' && itemOrTitle !== null) {
      const k = normalizeKey(itemOrTitle.title);
      const slugK = normalizeKey(itemOrTitle.slug);
      // Hold unsolved visual state briefly right before the flip animation plays
      if (suppressDoneKeys.has(k) || (slugK && suppressDoneKeys.has(slugK))) {
        return false;
      }
      const match = findArenaMatch(itemOrTitle.title);
      return (
        Boolean(itemOrTitle.isDone) ||
        Boolean(itemOrTitle.isVerified) ||
        completedKeys.has(k) ||
        (slugK && completedKeys.has(slugK)) ||
        (match ? completedKeys.has(normalizeKey(match.slug)) : false)
      );
    }
    const k = normalizeKey(itemOrTitle);
    if (suppressDoneKeys.has(k)) return false;
    const match = findArenaMatch(itemOrTitle);
    return completedKeys.has(k) || (match ? completedKeys.has(normalizeKey(match.slug)) : false);
  };

  const isQuestionJustDone = (title) => {
    const k = normalizeKey(title);
    const match = findArenaMatch(title);
    return justCompletedKeys.has(k) || (match ? justCompletedKeys.has(normalizeKey(match.slug)) : false);
  };

  const urlToSlug = (url) => {
    const m = String(url || '').match(/leetcode\.com\/problems\/([^/?#]+)/i);
    if (m) return m[1].toLowerCase();
    const cf = String(url || '').match(/codeforces\.com\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/i)
      || String(url || '').match(/codeforces\.com\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)/i);
    if (cf) return `${cf[1]}-${cf[2]}`.toLowerCase();
    return '';
  };

  /* Keep latest state readable inside event listeners */
  planQuestionsRef.current = planQuestions;
  completedKeysRef.current = completedKeys;

  const scheduleAnimTimeout = (fn, ms) => {
    const id = setTimeout(fn, ms);
    animTimerRef.current.push(id);
    return id;
  };

  const readPendingAnimQueue = () => {
    try {
      const q = JSON.parse(localStorage.getItem(`algomind_pending_anim_${userId}`) || 'null');
      return Array.isArray(q) ? q : [];
    } catch { return []; }
  };

  const writePendingAnimQueue = (q) => {
    try {
      if (!q || q.length === 0) localStorage.removeItem(`algomind_pending_anim_${userId}`);
      else localStorage.setItem(`algomind_pending_anim_${userId}`, JSON.stringify(q.slice(-10)));
    } catch { }
  };

  const maybeRefillSameTopicAfterComplete = (rowsAfterSolve) => {
    if (!Array.isArray(rowsAfterSolve) || rowsAfterSolve.length === 0) return;
    const doneSetLocal = completedKeysRef.current || new Set();
    const allDone = rowsAfterSolve.every((r) => {
      const k = normalizeKey(r.title);
      const s = normalizeKey(r.slug);
      return r.isDone || r.isVerified || doneSetLocal.has(k) || (s && doneSetLocal.has(s));
    });
    if (!allDone) return;

    const first = rowsAfterSolve[0];
    const existingTitles = new Set(rowsAfterSolve.map((r) => normalizeKey(r.title)));
    const extras = getSameTopicExtras(first.topicId, first.category, existingTitles, userId)
      .filter((r) => {
        const k = normalizeKey(r.title);
        const s = normalizeKey(r.slug);
        return !doneSetLocal.has(k) && !(s && doneSetLocal.has(s));
      });
    if (extras.length === 0) return;

    // Keep existing plan rows if all extras are also completed, otherwise swap in unsolved same-topic rows
    const nextRows = [...extras, ...rowsAfterSolve.filter((r) => !extras.some((e) => e.id === r.id))].slice(0, 3);
    setPlanQuestions(nextRows);
    try {
      localStorage.setItem(`algomind_dashboard_plan_cache_${userId}`, JSON.stringify(nextRows));
    } catch { }
  };

  // Auto-refill on load / sync if all 3 visible rows are already solved and no animation is playing
  useEffect(() => {
    if (animPlayingRef.current || heldTopOrderIds) return;
    if (!Array.isArray(planQuestions) || planQuestions.length === 0) return;
    const allSolved = planQuestions.every((r) => {
      const k = normalizeKey(r.title);
      const s = normalizeKey(r.slug);
      return r.isDone || r.isVerified || completedKeys.has(k) || (s && completedKeys.has(s));
    });
    if (allSolved) {
      maybeRefillSameTopicAfterComplete(planQuestions);
    }
  }, [planQuestions, completedKeys, heldTopOrderIds]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 3-stage visible animation when returning to Dashboard:
     (0) Brief settle pause showing row number (01/02/03)
     (1) Hold row order, 3D-flip number -> green tick & draw checkmark
     (2) Release order: solved row slides smoothly down, unsolved rows shift up & renumber
     (3) If all questions in current plan are now done, pull more from the SAME topic */
  const triggerVerifiedSequence = (newlyDonePlanIds, newlyDoneKeys, currentRows, { updatedRows = null } = {}) => {
    if (!newlyDoneKeys || newlyDoneKeys.length === 0) return;

    // If tab is hidden right now, queue the animation so the user sees it when returning
    if (document.visibilityState !== 'visible') {
      const q = readPendingAnimQueue();
      q.push({
        ids: newlyDonePlanIds,
        keys: newlyDoneKeys,
        orderIds: (currentRows || []).map((r) => r.id),
        ts: Date.now(),
      });
      writePendingAnimQueue(q);
      setSuppressDoneKeys((prev) => new Set([...prev, ...newlyDoneKeys]));
      return;
    }

    if (animPlayingRef.current) {
      const q = readPendingAnimQueue();
      q.push({
        ids: newlyDonePlanIds,
        keys: newlyDoneKeys,
        orderIds: (currentRows || []).map((r) => r.id),
        ts: Date.now(),
      });
      writePendingAnimQueue(q);
      return;
    }

    animPlayingRef.current = true;
    const rowsForHold = currentRows && currentRows.length > 0 ? currentRows : planQuestionsRef.current;

    if (newlyDonePlanIds.length > 0 && rowsForHold.length > 0) {
      setHeldTopOrderIds(rowsForHold.map((r) => r.id));
    }
    // Render pre-flip unsolved state for a moment so the eye catches the flip
    setSuppressDoneKeys(new Set(newlyDoneKeys));

    requestAnimationFrame(() => {
      scheduleAnimTimeout(() => {
        // Phase 1: flip number/circle -> green checkmark tick
        setSuppressDoneKeys(new Set());
        setFlippingKeys(new Set(newlyDoneKeys));
        setJustCompletedKeys(new Set(newlyDoneKeys));

        scheduleAnimTimeout(() => {
          // Phase 2: slide down & shift up ONLY if at least one unsolved row remains
          const doneIdsSet = new Set(newlyDonePlanIds);
          const doneKeysSet = new Set(newlyDoneKeys);
          const remainingUnsolved = rowsForHold.filter((r) => {
            if (doneIdsSet.has(r.id)) return false;
            const rk = normalizeKey(r.title);
            const rs = normalizeKey(r.slug);
            if (doneKeysSet.has(rk) || (rs && doneKeysSet.has(rs))) return false;
            return !r.isDone && !r.isVerified;
          }).length;

          if (newlyDonePlanIds.length > 0 && remainingUnsolved > 0) {
            setHeldTopOrderIds(null);
            setSlidingDownKeys(new Set(newlyDoneKeys));
            setShiftingUpActive(true);
          } else {
            setHeldTopOrderIds(null);
          }

          scheduleAnimTimeout(() => {
            setFlippingKeys(new Set());
            setSlidingDownKeys(new Set());
            setShiftingUpActive(false);
            setJustCompletedKeys(new Set());
            animPlayingRef.current = false;

            // Phase 3: if all rows in the current plan are now done, pull more from SAME topic
            const finalRows = updatedRows || planQuestionsRef.current;
            maybeRefillSameTopicAfterComplete(finalRows);

            // Play any next queued animation
            replayPendingAnimations();
          }, 720);
        }, 820);
      }, 280);
    });
  };

  const replayPendingAnimations = () => {
    if (document.visibilityState !== 'visible' || animPlayingRef.current) return;
    const queue = readPendingAnimQueue();
    if (queue.length === 0) return;
    const next = queue.shift();
    writePendingAnimQueue(queue);
    if (!next || !Array.isArray(next.keys) || next.keys.length === 0) return;
    const currentRows = planQuestionsRef.current;
    const orderRows = Array.isArray(next.orderIds) && next.orderIds.length > 0
      ? next.orderIds.map((id) => currentRows.find((r) => r.id === id)).filter(Boolean)
      : currentRows;
    triggerVerifiedSequence(next.ids || [], next.keys, orderRows.length > 0 ? orderRows : currentRows);
  };

  const persistSolvedPlanIds = (currentRows, newlyDonePlanIds, newlyDoneKeys) => {
    let updatedRows = currentRows;
    if (newlyDonePlanIds.length > 0) {
      try {
        const pKey = `algomind_plan_v2_${userId}`;
        const saved = JSON.parse(localStorage.getItem(pKey) || 'null') ?? {
          queue: ['arrays-1'],
          currentIdx: 0,
          completed: [],
          done: [],
          verified: [],
        };
        const dSet = new Set(saved.done ?? []);
        const vSet = new Set(saved.verified ?? []);
        newlyDonePlanIds.forEach((id) => { dSet.add(id); vSet.add(id); });
        localStorage.setItem(pKey, JSON.stringify({ ...saved, done: [...dSet], verified: [...vSet] }));
      } catch { }

      updatedRows = currentRows.map((r) =>
        newlyDonePlanIds.includes(r.id) ? { ...r, isDone: true, isVerified: true } : r
      );
      setPlanQuestions(updatedRows);
      try {
        localStorage.setItem(`algomind_dashboard_plan_cache_${userId}`, JSON.stringify(updatedRows));
      } catch { }
    }

    setCompletedKeys((prev) => {
      const next = new Set([...prev, ...newlyDoneKeys]);
      completedKeysRef.current = next;
      try {
        localStorage.setItem('algomind_completed_questions', JSON.stringify([...next]));
      } catch { }
      return next;
    });

    return updatedRows;
  };

  /* Live ref-backed check (never reads stale React closure inside window message listeners) */
  const isRowDoneLive = (itemOrTitle) => {
    const liveDone = completedKeysRef.current || new Set();
    if (typeof itemOrTitle === 'object' && itemOrTitle !== null) {
      const k = normalizeKey(itemOrTitle.title);
      const slugK = normalizeKey(itemOrTitle.slug);
      const match = findArenaMatch(itemOrTitle.title);
      return (
        Boolean(itemOrTitle.isDone) ||
        Boolean(itemOrTitle.isVerified) ||
        liveDone.has(k) ||
        (slugK && liveDone.has(slugK)) ||
        (match ? liveDone.has(normalizeKey(match.slug)) : false)
      );
    }
    const k = normalizeKey(itemOrTitle);
    const match = findArenaMatch(itemOrTitle);
    return liveDone.has(k) || (match ? liveDone.has(normalizeKey(match.slug)) : false);
  };

  /* Revert a local optimistic solve ONLY if server explicitly confirms it was NOT found after retry */
  const revertUnverifiedSolve = (planIds, keysToRevert) => {
    const revertSet = new Set(keysToRevert.filter(Boolean));
    if (planIds.length > 0) {
      try {
        const pKey = `algomind_plan_v2_${userId}`;
        const saved = JSON.parse(localStorage.getItem(pKey) || 'null');
        if (saved) {
          const idSet = new Set(planIds);
          localStorage.setItem(pKey, JSON.stringify({
            ...saved,
            done: (saved.done ?? []).filter((id) => !idSet.has(id)),
            verified: (saved.verified ?? []).filter((id) => !idSet.has(id)),
          }));
        }
      } catch { }
      setPlanQuestions((prev) => {
        const idSet = new Set(planIds);
        const reverted = prev.map((r) => (idSet.has(r.id) ? { ...r, isDone: false, isVerified: false } : r));
        try {
          localStorage.setItem(`algomind_dashboard_plan_cache_${userId}`, JSON.stringify(reverted));
        } catch { }
        return reverted;
      });
    }
    if (revertSet.size > 0) {
      setCompletedKeys((prev) => {
        const next = new Set([...prev].filter((k) => !revertSet.has(k)));
        completedKeysRef.current = next;
        try {
          localStorage.setItem('algomind_completed_questions', JSON.stringify([...next]));
        } catch { }
        return next;
      });
    }
  };

  /* Handle instant Accepted notification pushed from AlgoMind-Extension */
  const applyAcceptedSolveFromExtension = ({ slug, title, platform }) => {
    const currentRows = planQuestionsRef.current || [];
    const matchedPlanRows = currentRows.filter((r) => {
      const rs = normalizeKey(r.slug || urlToSlug(r.href));
      const rt = normalizeKey(r.title);
      return ((slug && rs === slug) || (title && rt === title)) && !isRowDoneLive(r);
    });

    const newlyDonePlanIds = matchedPlanRows.map((r) => r.id);
    const newlyDoneKeys = [];
    for (const r of matchedPlanRows) {
      newlyDoneKeys.push(normalizeKey(r.title));
      const rs = normalizeKey(r.slug || urlToSlug(r.href));
      if (rs) newlyDoneKeys.push(rs);
    }

    const daily = dailyQuestionRef.current;
    if (daily) {
      const ds = normalizeKey(urlToSlug(daily.url));
      const dt = normalizeKey(daily.title);
      if (((slug && ds === slug) || (title && dt === title)) && !isRowDoneLive(daily.title)) {
        newlyDoneKeys.push(dt);
        if (ds) newlyDoneKeys.push(ds);
      }
    }

    // Even if it isn't on the 3-row card, record the slug as completed
    if (newlyDoneKeys.length === 0) {
      if (slug) {
        setCompletedKeys((prev) => {
          const next = new Set([...prev, slug]);
          completedKeysRef.current = next;
          try { localStorage.setItem('algomind_completed_questions', JSON.stringify([...next])); } catch { }
          return next;
        });
      }
      return;
    }

    const dedupKeys = [...new Set(newlyDoneKeys.filter(Boolean))];
    const updatedRows = persistSolvedPlanIds(currentRows, newlyDonePlanIds, dedupKeys);
    try { localStorage.removeItem('algomind_pending_solve'); } catch { }

    triggerVerifiedSequence(newlyDonePlanIds, dedupKeys, currentRows, { updatedRows });

    // Confirm once with the backend after a short settle delay so LeetCode GraphQL has indexed it.
    // Reverts ONLY if the server explicitly confirms "Submission not found" on a retry (never on network error / not connected).
    if (user?.id && slug) {
      const verifyOnce = (attempt) => {
        api.post('/analytics/verify-solved/', {
          platform: platform || 'leetcode',
          slug,
          difficulty: matchedPlanRows[0]?.difficulty || 'medium',
          is_plan: matchedPlanRows.length > 0,
        }).then((res) => {
          if (res?.verified) {
            if (res?.new_rating && updateUser) updateUser({ rating: res.new_rating });
            return;
          }
          const notFound = String(res?.detail || '').toLowerCase().includes('not found');
          if (notFound && attempt === 0) {
            scheduleAnimTimeout(() => verifyOnce(1), 5000);
          } else if (notFound && attempt >= 1) {
            revertUnverifiedSolve(newlyDonePlanIds, dedupKeys);
          }
        }).catch(() => { });
      };
      scheduleAnimTimeout(() => verifyOnce(0), 2500);
    }
  };

  /* Auto-check backend ONCE on return from solving (fallback when extension is not installed) */
  const checkSolvedOnReturn = async (forceRefresh = false) => {
    if (!user?.id) return;
    let pending = null;
    try { pending = JSON.parse(localStorage.getItem('algomind_pending_solve') || 'null'); } catch { }
    if (!pending) return;

    const nowMs = Date.now();
    if (nowMs - lastAutoCheckRef.current < 12_000) return;
    lastAutoCheckRef.current = nowMs;

    setVerifyingCheck(true);
    try {
      const qs = forceRefresh ? '?refresh=1' : '';
      const res = await api.get(`/analytics/solved-slugs/${qs}`);
      const remoteSlugs = new Set((res?.slugs || []).map((s) => String(s).toLowerCase()));
      if (remoteSlugs.size === 0) return;

      const currentRows = planQuestionsRef.current;

      const newlyDonePlanIds = [];
      const newlyDoneKeys = [];

      for (const row of currentRows) {
        const s = normalizeKey(row.slug || urlToSlug(row.href));
        if (s && remoteSlugs.has(s) && !isRowDoneLive(row)) {
          newlyDonePlanIds.push(row.id);
          newlyDoneKeys.push(normalizeKey(row.title), s);
        }
      }

      const daily = dailyQuestionRef.current;
      if (daily) {
        const ds = normalizeKey(urlToSlug(daily.url));
        if (ds && remoteSlugs.has(ds) && !isRowDoneLive(daily.title)) {
          newlyDoneKeys.push(normalizeKey(daily.title), ds);
        }
      }

      if (newlyDoneKeys.length > 0) {
        const dedupKeys = [...new Set(newlyDoneKeys.filter(Boolean))];
        const updatedRows = persistSolvedPlanIds(currentRows, newlyDonePlanIds, dedupKeys);
        triggerVerifiedSequence(newlyDonePlanIds, dedupKeys, currentRows, { updatedRows });

        const pendingSlug = normalizeKey(urlToSlug(pending.url) || pending.slug);
        if ((pendingSlug && remoteSlugs.has(pendingSlug)) || dedupKeys.includes(normalizeKey(pending.title))) {
          try { localStorage.removeItem('algomind_pending_solve'); } catch { }
        }
      }
    } catch {
      // Keep cached state on transient failure
    } finally {
      setVerifyingCheck(false);
    }
  };

  /* Redirect to LeetCode/Codeforces in a new tab; keep user on Dashboard & tell extension to track */
  const handleSolveExternal = (title, url, { navigateToPlan = false } = {}) => {
    const slug = urlToSlug(url);
    const platform = String(url || '').includes('codeforces.com') ? 'codeforces' : 'leetcode';
    try {
      localStorage.setItem(
        'algomind_pending_solve',
        JSON.stringify({
          title: normalizeKey(title),
          slug,
          url,
          ts: Date.now(),
        })
      );
      window.postMessage(
        {
          type: 'ALGOMIND_TRACK_SOLVE',
          slug,
          title,
          url,
          platform,
          source: 'dashboard',
        },
        '*'
      );
    } catch { }
    lastAutoCheckRef.current = 0;
    window.open(url, '_blank', 'noopener,noreferrer');
    if (navigateToPlan) navigate('/plan-view');
  };

  /* Open ANY problem inside built-in Arena IDE (even if not in local question bank) */
  const handleSolveInIDE = (problem) => {
    const title = problem?.title || '';
    const match = findArenaMatch(title);
    try {
      if (match) {
        sessionStorage.removeItem('algomind_arena_custom_question');
        sessionStorage.setItem('algomind_arena_selected_id', String(match.id));
        sessionStorage.setItem('algomind_arena_show_ide', 'true');
      } else {
        const slug = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'custom-problem';
        const diffRaw = (problem?.difficulty || 'medium').toLowerCase();
        const diffLabel = diffRaw.charAt(0).toUpperCase() + diffRaw.slice(1);
        const topicLabel = problem?.category || problem?.topic || 'DSA';
        const platLabel = problem?.platform === 'codeforces' ? 'Codeforces' : 'LeetCode';
        const customQuestion = {
          id: `custom-${slug}`,
          number: 'Ext',
          title,
          slug,
          diff: diffLabel,
          topic: topicLabel,
          tags: [topicLabel, platLabel],
          companies: [],
          externalUrl: problem?.href || problem?.url || `https://leetcode.com/problems/${slug}/`,
          platform: problem?.platform || 'leetcode',
          statement: `This problem is not yet bundled in the local Arena database.\n\nYou can write, run, and test your solution here in the IDE and use MILO for hints, or open the full problem statement on ${platLabel}.`,
          hints: ['Break the problem into smaller subproblems and verify edge cases.', 'Check time and space complexity before optimizing.'],
          examples: [],
          constraints: [],
          starterCode: {
            cpp: `// ${title}\n#include <bits/stdc++.h>\nusing namespace std;\n\nclass Solution {\npublic:\n    void solve() {\n        // Write your solution here\n    }\n};\n`,
            python: `# ${title}\nclass Solution:\n    def solve(self):\n        # Write your solution here\n        pass\n`,
            java: `// ${title}\nclass Solution {\n    public void solve() {\n        // Write your solution here\n    }\n}\n`,
            javascript: `// ${title}\nfunction solve() {\n    // Write your solution here\n}\n`,
          },
          testCases: [
            {
              id: 1,
              label: 'Case 1',
              paramName: 'stdin',
              inputValue: '',
              expectedOutput: '',
              rawStdin: '',
            },
          ],
          solution: {
            approach: 'External Problem',
            timeComplexity: '-',
            spaceComplexity: '-',
            explanation: `No bundled editorial yet. Open ${title} on ${platLabel} or ask MILO for guided hints.`,
          },
        };
        sessionStorage.setItem('algomind_arena_custom_question', JSON.stringify(customQuestion));
        sessionStorage.setItem('algomind_arena_selected_id', customQuestion.id);
        sessionStorage.setItem('algomind_arena_show_ide', 'true');
      }
    } catch { }
    navigate('/arena');
  };

  /* Use REAL questions from PlanViewPage (persistent across days, never random weak-area placeholders) */
  const rawPlanTasks = planQuestions.length > 0 ? planQuestions : [];
  const planTitles = new Set(rawPlanTasks.map((t) => t.title.toLowerCase()));
  // Hold original order during the flip phase before sliding completed rows down
  const planTasks = heldTopOrderIds
    ? heldTopOrderIds.map((id) => rawPlanTasks.find((t) => t.id === id)).filter(Boolean)
    : [
      ...rawPlanTasks.filter((t) => !isQuestionDone(t)),
      ...rawPlanTasks.filter((t) => isQuestionDone(t)),
    ];
  const dailyPool = Object.entries(TOPIC_PROBLEMS).flatMap(([slug, items]) =>
    items.map((item) => ({
      ...item,
      topic: slug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' '),
    }))
  );
  const uniqueDailyPool = dailyPool.filter(
    (item, idx, arr) =>
      !planTitles.has(item.title.toLowerCase()) &&
      arr.findIndex((x) => x.title === item.title) === idx
  );
  const now = new Date();
  const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  const activePool = uniqueDailyPool.length > 0 ? uniqueDailyPool : dailyPool;
  // Show subtle plain text when all required problems in the active topic are completed
  const canMoveToNextTopic = (() => {
    try {
      const pool = JSON.parse(localStorage.getItem(`algomind_dashboard_topic_pool_${userId}`) || 'null');
      const saved = JSON.parse(localStorage.getItem(`algomind_plan_v2_${userId}`) || 'null');
      const doneIds = new Set([...(saved?.done ?? []), ...(saved?.verified ?? [])]);
      if (pool && Array.isArray(pool.rows) && pool.rows.length > 0) {
        const compulsory = pool.rows.filter((r) => !r.isOptional);
        if (compulsory.length > 0) {
          return compulsory.every((r) => {
            const k = normalizeKey(r.title);
            const s = normalizeKey(r.slug);
            return doneIds.has(r.id) || r.isDone || r.isVerified || completedKeys.has(k) || (s && completedKeys.has(s));
          });
        }
      }
    } catch { }
    return planTasks.length > 0 && planTasks.every((t) => isQuestionDone(t));
  })();

  const dailyQuestion = activePool[dayOfYear % activePool.length];
  dailyQuestionRef.current = dailyQuestion;

  const getDiffStyle = (diffRaw) => {
    const d = (diffRaw || 'medium').toLowerCase();
    if (d === 'easy') {
      return {
        color: isDark ? '#6BBF97' : '#2F855A',
        bg: isDark ? 'rgba(95, 168, 133, 0.12)' : 'rgba(47, 133, 90, 0.10)',
      };
    }
    if (d === 'hard') {
      return {
        color: isDark ? '#D97777' : '#B83232',
        bg: isDark ? 'rgba(217, 119, 119, 0.12)' : 'rgba(184, 50, 50, 0.10)',
      };
    }
    return {
      color: isDark ? '#D4A85E' : '#A16207',
      bg: isDark ? 'rgba(212, 168, 94, 0.12)' : 'rgba(161, 98, 7, 0.10)',
    };
  };

  return (
    <div className="dashboard-layout min-h-screen flex" style={{ background: bg, color: textPri }}>
      <Sidebar isDark={isDark} navigate={navigate} toggleTheme={toggleTheme} onOpenChat={handleOpenChat} />

      <div className="flex-grow min-w-0 flex flex-col min-h-screen overflow-x-clip">
        <div className="main-container flex flex-col flex-grow min-w-0">
          <Header theme={theme} toggleTheme={toggleTheme} onOpenChat={handleOpenChat} />

          <main className="w-full px-6 lg:px-8 pb-6 pt-1 flex flex-col gap-5 flex-grow page-enter">

            {/* Top Greeting */}
            <div>
              <h1 className="font-bold font-headline tracking-tight" style={{ color: textPri }}>
                {greeting.title}
              </h1>
              <blockquote className="quote-hang text-sm font-normal mt-1 leading-relaxed" style={{ color: textSec }}>
                {greeting.quote}
              </blockquote>
            </div>

            {/* Main Dashboard Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">

              {/* Left Column: Priority Area -> 3-Question Plan Table -> Daily Question */}
              <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">

                {/* Priority Area Card (Black & Grey Mixed Gradient + Radiant Shining Star) */}
                <section
                  className="relative overflow-hidden rounded-2xl p-6 task-card-anim stagger-1 dash-card-hover"
                  style={{
                    background: priorityBg,
                    border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(9,9,11,0.12)'}`,
                    boxShadow: isDark
                      ? '0 18px 40px -24px rgba(0,0,0,0.85)'
                      : '0 12px 30px -18px rgba(9,9,11,0.16)',
                  }}
                >
                  {/* Ambient radial light behind corner glint */}
                  <div
                    className="star-glow pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-full"
                    style={{
                      background: isDark
                        ? 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 40%, transparent 72%)'
                        : 'radial-gradient(circle, rgba(9,9,11,0.09) 0%, rgba(9,9,11,0.02) 45%, transparent 72%)',
                    }}
                    aria-hidden="true"
                  />

                  {/* Low-density uniformly spread ambient light stars */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                    {[
                      { top: '16%', left: '8%', size: 2, delay: '0s', dur: '5.8s' },
                      { top: '20%', left: '26%', size: 1.5, delay: '1.4s', dur: '7.1s' },
                      { top: '14%', left: '44%', size: 2, delay: '2.8s', dur: '6.3s' },
                      { top: '22%', left: '62%', size: 1.5, delay: '0.7s', dur: '6.8s' },
                      { top: '18%', left: '78%', size: 2, delay: '3.6s', dur: '5.5s' },
                      { top: '52%', left: '14%', size: 1.5, delay: '2.1s', dur: '6.9s' },
                      { top: '48%', left: '34%', size: 2, delay: '4.2s', dur: '5.9s' },
                      { top: '54%', left: '53%', size: 1.5, delay: '1.1s', dur: '7.4s' },
                      { top: '46%', left: '71%', size: 1.5, delay: '3.0s', dur: '6.2s' },
                      { top: '56%', left: '89%', size: 2, delay: '0.4s', dur: '6.6s' },
                      { top: '82%', left: '10%', size: 1.5, delay: '3.3s', dur: '6.4s' },
                      { top: '86%', left: '29%', size: 2, delay: '0.9s', dur: '7.2s' },
                      { top: '80%', left: '48%', size: 1.5, delay: '2.5s', dur: '5.7s' },
                      { top: '84%', left: '66%', size: 2, delay: '4.0s', dur: '6.5s' },
                      { top: '79%', left: '84%', size: 1.5, delay: '1.8s', dur: '7.0s' },
                    ].map((s, i) => (
                      <span
                        key={i}
                        className="ambient-star absolute rounded-full"
                        style={{
                          top: s.top,
                          left: s.left,
                          width: `${s.size}px`,
                          height: `${s.size}px`,
                          background: isDark ? 'rgba(255,255,255,0.85)' : 'rgba(9,9,11,0.45)',
                          animationDelay: s.delay,
                          animationDuration: s.dur,
                        }}
                      />
                    ))}
                  </div>

                  {/* Minimal corner glint: 1 horizontal + 1 vertical thin rectangle fading outward from center (no dot) */}
                  <div
                    className="corner-glint pointer-events-none absolute -top-2 right-0 w-28 h-24 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    {/* Horizontal thin rectangle: bright at center, fades outward */}
                    <span
                      className="absolute h-[1.5px] w-28"
                      style={{
                        background: isDark
                          ? 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.28) 28%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0.28) 72%, rgba(255,255,255,0) 100%)'
                          : 'linear-gradient(90deg, rgba(9,9,11,0) 0%, rgba(9,9,11,0.22) 28%, rgba(9,9,11,0.78) 50%, rgba(9,9,11,0.22) 72%, rgba(9,9,11,0) 100%)',
                      }}
                    />
                    {/* Vertical thin rectangle: bright at center, fades outward */}
                    <span
                      className="absolute w-[1.5px] h-24"
                      style={{
                        background: isDark
                          ? 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.28) 28%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0.28) 72%, rgba(255,255,255,0) 100%)'
                          : 'linear-gradient(180deg, rgba(9,9,11,0) 0%, rgba(9,9,11,0.22) 28%, rgba(9,9,11,0.78) 50%, rgba(9,9,11,0.22) 72%, rgba(9,9,11,0) 100%)',
                      }}
                    />
                  </div>

                  <div className="relative z-[1] flex flex-col sm:flex-row sm:items-end justify-between gap-4 pr-10">
                    <div className="min-w-0">
                      {loading ? (
                        <div className="mt-1 space-y-2">
                          <div className="h-5 w-48 rounded shimmer" />
                          <div className="h-3.5 w-72 rounded shimmer" />
                        </div>
                      ) : (
                        <>
                          <h2 className="font-semibold tracking-tight" style={{ color: textPri }}>
                            {hasWeak
                              ? topWeak.topic_name
                              : platforms.length === 0
                                ? 'Connect a coding platform'
                                : 'Steady problem solving'}
                          </h2>
                          <p className="text-sm mt-1.5 leading-relaxed max-w-xl" style={{ color: textSec }}>
                            {hasWeak
                              ? `${topWeak.solved ?? 0} solved in ${topWeak.topic_name}. Prioritizing focused drills here will close your biggest current gap.`
                              : platforms.length === 0
                                ? 'Link LeetCode or Codeforces to detect weak topics and build a targeted practice queue.'
                                : 'No major weak topic flagged right now. Continue working through the plan below to keep momentum.'}
                          </p>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('/plan-view')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold transition-gpu cursor-pointer"
                        style={{
                          background: isDark ? '#F4F4F5' : '#FFFFFF',
                          color: isDark ? '#09090B' : '#18181B',
                          border: isDark ? 'none' : `1px solid ${border}`,
                        }}
                      >
                        Open Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/analytics')}
                        className="px-3.5 py-2 rounded-lg text-xs font-medium transition-gpu cursor-pointer"
                        style={{
                          background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.05)',
                          color: textPri,
                          border: `1px solid ${border}`,
                        }}
                      >
                        Analytics
                      </button>
                    </div>
                  </div>
                </section>

                {/* Current Plan Table (3 Questions) */}
                <section
                  className="rounded-2xl overflow-hidden task-card-anim stagger-2 dash-card-hover"
                  style={{ background: cardBg, border: `1px solid ${border}` }}
                >
                  <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <h3 className="font-semibold" style={{ color: textPri }}>Current Plan</h3>
                      <p className="text-xs mt-0.5 truncate" style={{ color: textSec }}>
                        {planTasks[0]?.category ? `Active topic: ${planTasks[0].category}` : 'Next 3 problems from your practice plan'}
                        {verifyingCheck ? ' · Checking status...' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {canMoveToNextTopic && (
                        <span
                          className="text-xs font-medium whitespace-nowrap"
                          style={{ color: isDark ? '#6BBF97' : '#2F855A' }}
                        >
                          Can move to next topic
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate('/plan-view')}
                        className="text-xs font-medium transition-colors cursor-pointer hover:opacity-80 whitespace-nowrap"
                        style={{ color: textSec }}
                      >
                        View all
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr style={{ borderTop: `1px solid ${border}`, borderBottom: `1px solid ${border}` }}>
                          <th className="py-2.5 pl-5 pr-3 text-xs font-medium w-10" style={{ color: textSec }}>#</th>
                          <th className="py-2.5 px-3 text-xs font-medium" style={{ color: textSec }}>Problem</th>
                          <th className="py-2.5 px-3 text-xs font-medium hidden sm:table-cell" style={{ color: textSec }}>Topic</th>
                          <th className="py-2.5 px-3 text-xs font-medium" style={{ color: textSec }}>Difficulty</th>
                          <th className="py-2.5 pl-3 pr-5 text-xs font-medium text-right" style={{ color: textSec }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planTasks.length === 0 ? (
                          [1, 2, 3].map((row) => (
                            <tr key={row} style={{ borderBottom: row < 3 ? `1px solid ${border}` : 'none' }}>
                              <td className="py-3.5 pl-5 pr-3"><div className="h-3 w-4 rounded shimmer" /></td>
                              <td className="py-3.5 px-3"><div className="h-3.5 w-44 rounded shimmer" /></td>
                              <td className="py-3.5 px-3 hidden sm:table-cell"><div className="h-3 w-20 rounded shimmer" /></td>
                              <td className="py-3.5 px-3"><div className="h-4 w-14 rounded shimmer" /></td>
                              <td className="py-3.5 pl-3 pr-5 text-right"><div className="h-6 w-12 rounded ml-auto shimmer" /></td>
                            </tr>
                          ))
                        ) : (
                          planTasks.map((task, idx) => {
                            const ds = getDiffStyle(task.difficulty);
                            const diffLabel =
                              task.difficulty.charAt(0).toUpperCase() + task.difficulty.slice(1);
                            const done = isQuestionDone(task);
                            const justDone = isQuestionJustDone(task.title);
                            const isSlidingDown = slidingDownKeys.has(normalizeKey(task.title)) || slidingDownKeys.has(normalizeKey(task.slug));
                            const shouldShiftUp = shiftingUpActive && !done;
                            const isFlipping = flippingKeys.has(normalizeKey(task.title)) || flippingKeys.has(normalizeKey(task.slug));
                            const unsolvedNumber = done
                              ? idx + 1
                              : planTasks.slice(0, idx + 1).filter((r) => !isQuestionDone(r)).length;
                            return (
                              <tr
                                key={task.id || task.title}
                                className={`dash-row-anim${isSlidingDown ? ' plan-row-slide-bottom' : ''}${shouldShiftUp ? ' plan-row-shift-up' : ''}`}
                                style={{
                                  borderBottom: idx < planTasks.length - 1 ? `1px solid ${border}` : 'none',
                                  opacity: done && !isFlipping ? 0.72 : 1,
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.background = isDark
                                    ? 'rgba(255,255,255,0.03)'
                                    : 'rgba(9,9,11,0.025)';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.background = 'transparent';
                                }}
                              >
                                <td className="py-3.5 pl-5 pr-3 w-12">
                                  {/* Non-clickable 3D flip indicator: number -> green tick */}
                                  <div
                                    className={`flip-badge${done ? ' is-done' : ''}`}
                                    aria-label={done ? 'Verified solved' : `Problem ${unsolvedNumber}`}
                                  >
                                    <div className="flip-badge-inner">
                                      <div
                                        className="flip-face"
                                        style={{
                                          background: 'transparent',
                                          border: `1px solid ${border}`,
                                          color: textSec,
                                        }}
                                      >
                                        <span className="text-[10px] font-mono leading-none">
                                          {String(unsolvedNumber).padStart(2, '0')}
                                        </span>
                                      </div>
                                      <div
                                        className="flip-face flip-face-back"
                                        style={{
                                          background: isDark ? 'rgba(95, 168, 133, 0.16)' : 'rgba(47, 133, 90, 0.12)',
                                          border: `1px solid ${isDark ? '#5FA885' : '#2F855A'}`,
                                        }}
                                      >
                                        <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="none">
                                          <path
                                            className={justDone || isFlipping ? 'tick-path-draw' : ''}
                                            d="M4.5 10.5L8.2 14.2L15.5 6.8"
                                            stroke={isDark ? '#6BBF97' : '#2F855A'}
                                            strokeWidth="2.2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                          />
                                        </svg>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td
                                  className={`py-3.5 px-3 text-sm font-medium max-w-[230px] truncate${done ? ' line-through' : ''}`}
                                  style={{ color: done ? textSec : textPri }}
                                >
                                  {task.title}
                                </td>
                                <td className="py-3.5 px-3 text-xs hidden sm:table-cell" style={{ color: textSec }}>
                                  {task.category}
                                </td>
                                <td className="py-3.5 px-3">
                                  <span
                                    className="inline-block px-2 py-0.5 rounded-md text-xs font-medium"
                                    style={{ color: ds.color, background: ds.bg }}
                                  >
                                    {diffLabel}
                                  </span>
                                </td>
                                <td className="py-3.5 pl-3 pr-5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleSolveInIDE(task)}
                                      title="Open in built-in Arena IDE"
                                      className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                                      style={{
                                        background: 'transparent',
                                        color: textSec,
                                        border: `1px solid ${border}`,
                                      }}
                                    >
                                      IDE
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSolveExternal(task.title, task.href, { navigateToPlan: false })}
                                      title={done ? `Solved — click to open on ${task.platform === 'codeforces' ? 'Codeforces' : 'LeetCode'}` : `Solve on ${task.platform === 'codeforces' ? 'Codeforces' : 'LeetCode'}`}
                                      className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                                      style={
                                        done
                                          ? {
                                            background: isDark ? 'rgba(95, 168, 133, 0.12)' : 'rgba(47, 133, 90, 0.10)',
                                            color: isDark ? '#6BBF97' : '#2F855A',
                                            border: `1px solid ${isDark ? 'rgba(95, 168, 133, 0.35)' : 'rgba(47, 133, 90, 0.28)'}`,
                                          }
                                          : {
                                            background: surfaceLo,
                                            color: textPri,
                                            border: `1px solid ${border}`,
                                          }
                                      }
                                    >
                                      {done ? 'Solved' : 'Solve'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Daily Question (single card below the plan table) */}
                {dailyQuestion && (() => {
                  const ds = getDiffStyle(dailyQuestion.difficulty);
                  const diffLabel =
                    dailyQuestion.difficulty.charAt(0).toUpperCase() + dailyQuestion.difficulty.slice(1);
                  const dailyDone = isQuestionDone(dailyQuestion.title);
                  const dailyJustDone = isQuestionJustDone(dailyQuestion.title);
                  return (
                    <section
                      className={`rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 task-card-anim stagger-3 dash-card-hover${dailyJustDone ? ' question-slide-down' : ''}`}
                      style={{ background: cardBg, border: `1px solid ${border}` }}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {/* Non-clickable 3D flip indicator: circle -> green tick */}
                        <div
                          className={`mt-0.5 flip-badge${dailyDone ? ' is-done' : ''}`}
                          aria-label={dailyDone ? 'Daily question verified solved' : 'Daily question pending'}
                        >
                          <div className="flip-badge-inner">
                            <div
                              className="flip-face"
                              style={{
                                background: 'transparent',
                                border: `1px solid ${border}`,
                              }}
                            />
                            <div
                              className="flip-face flip-face-back"
                              style={{
                                background: isDark ? 'rgba(95, 168, 133, 0.16)' : 'rgba(47, 133, 90, 0.12)',
                                border: `1px solid ${isDark ? '#5FA885' : '#2F855A'}`,
                              }}
                            >
                              <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="none">
                                <path
                                  className={dailyJustDone ? 'tick-path-draw' : ''}
                                  d="M4.5 10.5L8.2 14.2L15.5 6.8"
                                  stroke={isDark ? '#6BBF97' : '#2F855A'}
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <span
                            className="text-xs font-medium uppercase tracking-[0.1em]"
                            style={{ color: textSec }}
                          >
                            Daily Question
                          </span>
                          <div className="flex flex-wrap items-center gap-2.5 mt-1">
                            <h3
                              className="font-semibold truncate"
                              style={{ color: textPri }}
                            >
                              {dailyQuestion.title}
                            </h3>
                            <span
                              className="inline-block px-2 py-0.5 rounded-md text-xs font-medium shrink-0"
                              style={{ color: ds.color, background: ds.bg }}
                            >
                              {diffLabel}
                            </span>
                          </div>
                          <p className="text-xs mt-1" style={{ color: textSec }}>
                            {dailyQuestion.topic} · {dailyQuestion.platform === 'codeforces' ? 'Codeforces' : 'LeetCode'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSolveInIDE(dailyQuestion)}
                          className="inline-flex items-center px-3 py-2 rounded-lg text-xs font-medium cursor-pointer"
                          style={{
                            background: 'transparent',
                            color: textPri,
                            border: `1px solid ${border}`,
                          }}
                        >
                          Open in IDE
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSolveExternal(dailyQuestion.title, dailyQuestion.url, { navigateToPlan: false })}
                          title={dailyDone ? `Solved — click to open on ${dailyQuestion.platform === 'codeforces' ? 'Codeforces' : 'LeetCode'}` : `Solve on ${dailyQuestion.platform === 'codeforces' ? 'Codeforces' : 'LeetCode'}`}
                          className="inline-flex items-center px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                          style={
                            dailyDone
                              ? {
                                background: isDark ? 'rgba(95, 168, 133, 0.14)' : 'rgba(47, 133, 90, 0.12)',
                                color: isDark ? '#6BBF97' : '#2F855A',
                                border: `1px solid ${isDark ? 'rgba(95, 168, 133, 0.38)' : 'rgba(47, 133, 90, 0.30)'}`,
                              }
                              : {
                                background: isDark ? '#F4F4F5' : '#FFFFFF',
                                color: isDark ? '#09090B' : '#18181B',
                                border: isDark ? 'none' : `1px solid ${border}`,
                              }
                          }
                        >
                          {dailyDone ? 'Solved' : 'Solve Today'}
                        </button>
                      </div>
                    </section>
                  );
                })()}
              </div>

              {/* Right Column: Current Target & Where You Are Bar */}
              <div className="lg:col-span-4 flex flex-col gap-4 min-w-0">
                <section
                  className="rounded-2xl p-5 flex flex-col gap-4 task-card-anim stagger-2 dash-card-hover"
                  style={{ background: cardBg, border: `1px solid ${border}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold" style={{ color: textPri }}>Current Target</h3>
                    <span className="text-xs font-mono" style={{ color: textSec }}>
                      {progressPct}%
                    </span>
                  </div>

                  {loading ? (
                    <div className="space-y-3">
                      <div className="h-7 w-28 rounded shimmer" />
                      <div className="h-2.5 w-full rounded-full shimmer" />
                      <div className="h-3 w-40 rounded shimmer" />
                    </div>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold font-mono tracking-tight" style={{ color: textPri }}>
                          {totalSolved}
                        </span>
                        <span className="text-xs font-mono" style={{ color: textSec }}>
                          / {nextTarget} solved
                        </span>
                      </div>

                      {/* Where You Are Progress Bar */}
                      <div>
                        <div
                          className="relative h-2.5 w-full rounded-full overflow-hidden"
                          style={{ background: isDark ? '#1F1F24' : '#E2E2E7' }}
                          role="progressbar"
                          aria-valuenow={progressPct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="Progress toward current problem target"
                        >
                          <div
                            className="h-full w-full rounded-full transition-transform duration-500 ease-out will-change-transform"
                            style={{
                              transform: `scaleX(${progressPct / 100})`,
                              transformOrigin: 'left center',
                              background: isDark
                                ? 'linear-gradient(90deg, #52525B 0%, #A1A1AA 55%, #F4F4F5 100%)'
                                : 'linear-gradient(90deg, #C4B5FD 0%, #A78BFA 55%, #7C3AED 100%)',
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between mt-2 text-xs font-mono" style={{ color: textSec }}>
                          <span>0</span>
                          <span style={{ color: textPri }}>{totalSolved} solved</span>
                          <span>{nextTarget}</span>
                        </div>
                      </div>

                      <div
                        className="pt-3 flex items-center justify-between text-xs"
                        style={{ borderTop: `1px solid ${border}`, color: textSec }}
                      >
                        <span>Remaining to target</span>
                        <span className="font-mono font-medium" style={{ color: textPri }}>
                          {remaining}
                        </span>
                      </div>

                      {platforms.length > 0 ? (
                        <div className="flex flex-col gap-2 pt-1">
                          {platforms.slice(0, 3).map((plat) => {
                            const rawName = String(plat.platform_name || plat.platform || '').toLowerCase();
                            const displayName = rawName === 'leetcode'
                              ? 'LeetCode'
                              : rawName === 'codeforces'
                                ? 'Codeforces'
                                : rawName === 'codechef'
                                  ? 'CodeChef'
                                  : rawName === 'hackerrank'
                                    ? 'HackerRank'
                                    : (rawName || 'Platform');
                            return (
                              <div
                                key={rawName || plat.id}
                                className="flex items-center justify-between px-3 py-2 rounded-lg text-xs"
                                style={{ background: surface, border: `1px solid ${border}` }}
                              >
                                <span className="font-medium" style={{ color: textPri }}>
                                  {displayName}
                                </span>
                                <span className="font-mono" style={{ color: textSec }}>
                                  {plat.stats?.problems_solved ?? 0} solved
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate('/analytics')}
                          className="w-full py-2 rounded-lg text-xs font-medium transition-gpu cursor-pointer"
                          style={{
                            background: surfaceLo,
                            color: textPri,
                            border: `1px solid ${border}`,
                          }}
                        >
                          Connect Platforms
                        </button>
                      )}
                    </>
                  )}
                </section>
              </div>
            </div>
          </main>
        </div>
      </div>

      {/* Chat Drawer */}
      {chatFriend && (
        <>
          <div className="fixed inset-0 z-[299] bg-black/30 backdrop-blur-sm"
            onClick={() => setChatFriend(null)} />
          <ChatDrawer
            friend={chatFriend}
            onClose={() => setChatFriend(null)}
            isDark={isDark}
          />
        </>
      )}
    </div>
  );
}

export default Dashboard;
