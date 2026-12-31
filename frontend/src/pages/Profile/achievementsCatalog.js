/**
 * AlgoMind Badges Catalog — Exactly 300 unique, clean badges.
 * Restrained monotone + single muted accent palette (no rainbow gradients, no emojis).
 *
 * Breakdown:
 * - Solving Volume:   30 badges
 * - Daily Streaks:    25 badges
 * - Contests:         25 badges
 * - Rating Tiers:     20 badges
 * - DSA Topics:      150 badges (25 topics x 6 tiers)
 * - Core CS:          25 badges (5 subjects x 5 badges)
 * - Practice & Arena: 25 badges
 * Total:             300 badges
 */

const TONE = {
  zinc:   { color: '#A1A1AA', grad: 'linear-gradient(145deg, #27272A 0%, #18181B 100%)' },
  silver: { color: '#D4D4D8', grad: 'linear-gradient(145deg, #3F3F46 0%, #18181B 100%)' },
  slate:  { color: '#94A3B8', grad: 'linear-gradient(145deg, #334155 0%, #18181B 100%)' },
  sage:   { color: '#6BBF97', grad: 'linear-gradient(145deg, #1E332B 0%, #141716 100%)' },
  amber:  { color: '#D4A85E', grad: 'linear-gradient(145deg, #332A1C 0%, #171512 100%)' },
  violet: { color: '#A78BFA', grad: 'linear-gradient(145deg, #2C2442 0%, #16141C 100%)' },
};

const makeBadge = ({
  id,
  category,
  title,
  subtitle,
  description,
  icon,
  tone = 'zinc',
  current = 0,
  target = 1,
  earned = false,
  metricText,
}) => {
  const palette = TONE[tone] || TONE.zinc;
  return {
    id,
    category,
    title,
    subtitle,
    description,
    icon,
    badgeColor: palette.color,
    gradient: palette.grad,
    glow: 'none',
    current,
    target,
    earned: Boolean(earned),
    metricText: metricText ?? `${Math.min(current, target)} / ${target}`,
  };
};

export function buildAchievements({
  totalSolved = 0,
  bestStreak = 0,
  totalContests = 0,
  maxRating = 0,
  completedPlanTopics = new Set(),
  getTopicSolved = () => 0,
  platforms = [],
  user = {},
}) {
  const badges = [];
  const planCount = completedPlanTopics instanceof Set ? completedPlanTopics.size : (completedPlanTopics?.length ?? 0);
  const platformCount = Array.isArray(platforms) ? platforms.length : 0;
  const userRating = Math.max(maxRating || 0, Number(user?.rating || 0));

  /* ── 1. SOLVING VOLUME (30 badges) ── */
  const solveTargets = [
    1, 3, 5, 10, 15, 25, 35, 50, 75, 100,
    125, 150, 175, 200, 250, 300, 350, 400, 450, 500,
    600, 700, 800, 900, 1000, 1250, 1500, 1750, 2000, 2500,
  ];
  const solveNames = [
    'First Accepted', 'Warmup', 'Five Down', 'Ten Solved', 'Early Pace',
    'Quarter Century', 'Steady Start', 'Fifty Club', 'Seventy-Five', 'One Hundred',
    'Hundred Twenty-Five', 'Hundred Fifty', 'Hundred Seventy-Five', 'Two Hundred', 'Two Fifty',
    'Three Hundred', 'Three Fifty', 'Four Hundred', 'Four Fifty', 'Five Hundred',
    'Six Hundred', 'Seven Hundred', 'Eight Hundred', 'Nine Hundred', 'One Thousand',
    'Twelve Fifty', 'Fifteen Hundred', 'Seventeen Fifty', 'Two Thousand', 'Twenty-Five Hundred',
  ];
  solveTargets.forEach((t, i) => {
    const tone = i < 9 ? 'zinc' : i < 19 ? 'silver' : i < 24 ? 'sage' : 'violet';
    const icon = i < 9 ? 'check_circle' : i < 19 ? 'code' : i < 24 ? 'verified' : 'workspace_premium';
    badges.push(makeBadge({
      id: `solve-${t}`,
      category: 'Solving',
      title: solveNames[i],
      subtitle: `${t.toLocaleString()} solved`,
      description: `Solve ${t.toLocaleString()} problem${t === 1 ? '' : 's'} across connected platforms.`,
      icon,
      tone,
      current: totalSolved,
      target: t,
      earned: totalSolved >= t,
      metricText: `${Math.min(totalSolved, t).toLocaleString()} / ${t.toLocaleString()} solved`,
    }));
  });

  /* ── 2. DAILY STREAKS (25 badges) ── */
  const streakTargets = [
    1, 2, 3, 5, 7, 10, 14, 21, 28, 30,
    40, 45, 50, 60, 75, 90, 100, 120, 150, 180,
    200, 250, 300, 365, 500,
  ];
  streakTargets.forEach((d, i) => {
    const label = d === 1 ? 'Day One'
      : d === 7 ? 'Full Week'
      : d === 14 ? 'Two Weeks'
      : d === 21 ? 'Three Weeks'
      : d === 30 ? 'One Month'
      : d === 60 ? 'Two Months'
      : d === 90 ? 'One Quarter'
      : d === 180 ? 'Half Year'
      : d === 365 ? 'Full Year'
      : `${d}-Day Run`;
    badges.push(makeBadge({
      id: `streak-${d}`,
      category: 'Streak',
      title: label,
      subtitle: `${d} day${d === 1 ? '' : 's'}`,
      description: `Maintain ${d} consecutive day${d === 1 ? '' : 's'} of active practice.`,
      icon: d >= 90 ? 'shield' : 'local_fire_department',
      tone: i < 8 ? 'zinc' : i < 16 ? 'amber' : 'violet',
      current: bestStreak,
      target: d,
      earned: bestStreak >= d,
      metricText: `${Math.min(bestStreak, d)} / ${d} days`,
    }));
  });

  /* ── 3. CONTESTS (25 badges) ── */
  const contestTargets = [
    1, 2, 3, 5, 8, 10, 12, 15, 20, 25,
    30, 35, 40, 50, 60, 75, 85, 100, 125, 150,
    175, 200, 250, 300, 400,
  ];
  contestTargets.forEach((c, i) => {
    badges.push(makeBadge({
      id: `contest-${c}`,
      category: 'Contests',
      title: c === 1 ? 'Contest Debut' : c === 10 ? 'Regular Competitor' : c === 50 ? 'Half-Century Rounds' : c === 100 ? 'Hundred Rounds' : `${c} Contests`,
      subtitle: `${c} round${c === 1 ? '' : 's'}`,
      description: `Participate in ${c} rated or timed programming contest${c === 1 ? '' : 's'}.`,
      icon: c >= 50 ? 'emoji_events' : 'timer',
      tone: i < 9 ? 'slate' : i < 17 ? 'silver' : 'violet',
      current: totalContests,
      target: c,
      earned: totalContests >= c,
      metricText: `${Math.min(totalContests, c)} / ${c} contests`,
    }));
  });

  /* ── 4. RATING TIERS (20 badges) ── */
  const ratingTiers = [
    { r: 800,  name: 'Entry Rated' },
    { r: 900,  name: 'Warm Slate' },
    { r: 1000, name: 'Thousand Mark' },
    { r: 1100, name: 'Steady Climber' },
    { r: 1200, name: 'Foundation XII' },
    { r: 1300, name: 'Tactical XIII' },
    { r: 1400, name: 'Specialist XIV' },
    { r: 1500, name: 'Mid-Tier XV' },
    { r: 1600, name: 'Expert XVI' },
    { r: 1700, name: 'Sharp XVII' },
    { r: 1800, name: 'Division I Ready' },
    { r: 1900, name: 'Candidate XIX' },
    { r: 2000, name: 'Rated MM' },
    { r: 2100, name: 'Senior Master' },
    { r: 2200, name: 'High Master' },
    { r: 2300, name: 'Elite XXIII' },
    { r: 2400, name: 'Apex XXIV' },
    { r: 2500, name: 'Benchmark XXV' },
    { r: 2600, name: 'Upper XXVI' },
    { r: 2800, name: 'Peak XXVIII' },
  ];
  ratingTiers.forEach((tier, i) => {
    badges.push(makeBadge({
      id: `rating-${tier.r}`,
      category: 'Rating',
      title: tier.name,
      subtitle: `${tier.r} rating`,
      description: `Reach a peak rating of ${tier.r} on a connected platform or AlgoMind.`,
      icon: tier.r >= 2000 ? 'military_tech' : 'trending_up',
      tone: i < 6 ? 'zinc' : i < 12 ? 'silver' : 'violet',
      current: userRating,
      target: tier.r,
      earned: userRating >= tier.r,
      metricText: `${Math.min(userRating, tier.r)} / ${tier.r} rating`,
    }));
  });

  /* ── 5. DSA TOPICS (25 topics x 6 tiers = 150 badges) ── */
  const dsaTopics = [
    { slug: 'array',               name: 'Arrays',             icon: 'view_array',          tone: 'slate' },
    { slug: 'string',              name: 'Strings',            icon: 'text_fields',         tone: 'slate' },
    { slug: 'hash-table',          name: 'Hash Table',         icon: 'tag',                 tone: 'zinc' },
    { slug: 'two-pointers',        name: 'Two Pointers',       icon: 'compare_arrows',      tone: 'zinc' },
    { slug: 'sliding-window',      name: 'Sliding Window',     icon: 'width_normal',        tone: 'slate' },
    { slug: 'prefix-sum',          name: 'Prefix Sum',         icon: 'functions',           tone: 'zinc' },
    { slug: 'binary-search',       name: 'Binary Search',      icon: 'search',              tone: 'sage' },
    { slug: 'sorting',             name: 'Sorting',            icon: 'sort',                tone: 'zinc' },
    { slug: 'linked-list',         name: 'Linked List',        icon: 'link',                tone: 'slate' },
    { slug: 'stack',               name: 'Stack',              icon: 'layers',              tone: 'zinc' },
    { slug: 'queue',               name: 'Queue',              icon: 'queue',               tone: 'zinc' },
    { slug: 'monotonic-stack',     name: 'Monotonic Stack',    icon: 'stacked_bar_chart',   tone: 'slate' },
    { slug: 'tree',                name: 'Trees',              icon: 'account_tree',        tone: 'sage' },
    { slug: 'binary-search-tree',  name: 'BST',                icon: 'park',                tone: 'sage' },
    { slug: 'heap',                name: 'Heap',               icon: 'pyramid',             tone: 'amber' },
    { slug: 'trie',                name: 'Trie',               icon: 'hub',                 tone: 'violet' },
    { slug: 'graph',               name: 'Graphs',             icon: 'polyline',            tone: 'sage' },
    { slug: 'breadth-first-search',name: 'BFS & DFS',          icon: 'route',               tone: 'sage' },
    { slug: 'shortest-path',       name: 'Shortest Path',      icon: 'alt_route',           tone: 'violet' },
    { slug: 'union-find',          name: 'Union-Find',         icon: 'device_hub',          tone: 'violet' },
    { slug: 'dynamic-programming', name: 'DP',                 icon: 'grid_on',             tone: 'violet' },
    { slug: 'greedy',              name: 'Greedy',             icon: 'bolt',                tone: 'amber' },
    { slug: 'backtracking',        name: 'Backtracking',       icon: 'undo',                tone: 'slate' },
    { slug: 'bit-manipulation',    name: 'Bit Manipulation',   icon: 'memory',              tone: 'zinc' },
    { slug: 'math',                name: 'Math',               icon: 'calculate',           tone: 'silver' },
  ];
  const topicTiers = [
    { target: 1,   rank: 'Intro' },
    { target: 5,   rank: 'I' },
    { target: 15,  rank: 'II' },
    { target: 30,  rank: 'III' },
    { target: 60,  rank: 'IV' },
    { target: 100, rank: 'V' },
  ];

  dsaTopics.forEach((topic) => {
    const solved = Number(getTopicSolved([topic.slug]) || 0);
    topicTiers.forEach((tier) => {
      badges.push(makeBadge({
        id: `topic-${topic.slug}-${tier.target}`,
        category: 'Topics',
        title: `${topic.name} ${tier.rank}`,
        subtitle: `${tier.target} solved`,
        description: `Solve ${tier.target} ${topic.name} problem${tier.target === 1 ? '' : 's'}.`,
        icon: topic.icon,
        tone: tier.target >= 60 ? 'violet' : topic.tone,
        current: solved,
        target: tier.target,
        earned: solved >= tier.target,
        metricText: `${Math.min(solved, tier.target)} / ${tier.target} in ${topic.name}`,
      }));
    });
  });

  /* ── 6. CORE CS & ENGINEERING (5 subjects x 5 = 25 badges) ── */
  const coreSubjects = [
    { key: 'os',      name: 'Operating Systems', icon: 'developer_board', items: ['Processes', 'Threads', 'Scheduling', 'Deadlocks', 'Virtual Memory'] },
    { key: 'dbms',    name: 'DBMS & SQL',        icon: 'storage',         items: ['Joins', 'Indexing', 'Transactions', 'Normalization', 'Query Plans'] },
    { key: 'net',     name: 'Networking',        icon: 'lan',             items: ['TCP/IP', 'HTTP', 'DNS', 'TLS Basics', 'Sockets'] },
    { key: 'sys',     name: 'System Design',     icon: 'architecture',    items: ['Caching', 'Load Balancing', 'Sharding', 'Queues', 'Rate Limiting'] },
    { key: 'oop',     name: 'OOP & Design',      icon: 'widgets',         items: ['Encapsulation', 'SOLID', 'Factory', 'Observer', 'Clean Interfaces'] },
  ];
  coreSubjects.forEach((subj) => {
    subj.items.forEach((label, idx) => {
      const target = (idx + 1) * 20;
      badges.push(makeBadge({
        id: `core-${subj.key}-${idx + 1}`,
        category: 'Core CS',
        title: `${subj.name}: ${label}`,
        subtitle: `${target} solved`,
        description: `Track ${label} readiness by reaching ${target} total solved problems.`,
        icon: subj.icon,
        tone: idx >= 3 ? 'violet' : 'slate',
        current: totalSolved,
        target,
        earned: totalSolved >= target,
        metricText: `${Math.min(totalSolved, target)} / ${target} solved`,
      }));
    });
  });

  /* ── 7. PRACTICE, PLANS & ARENA (25 badges) ── */
  const practiceBadges = [
    { id: 'prac-plan-1',   title: 'Plan Started',       sub: '1 plan topic',    desc: 'Complete 1 topic module in your Practice Plan.',        icon: 'edit_note',      tone: 'sage',   cur: planCount,     tgt: 1 },
    { id: 'prac-plan-2',   title: 'Two Modules',        sub: '2 plan topics',   desc: 'Complete 2 topic modules in your Practice Plan.',       icon: 'checklist',      tone: 'sage',   cur: planCount,     tgt: 2 },
    { id: 'prac-plan-3',   title: 'Three Modules',      sub: '3 plan topics',   desc: 'Complete 3 topic modules in your Practice Plan.',       icon: 'checklist',      tone: 'sage',   cur: planCount,     tgt: 3 },
    { id: 'prac-plan-5',   title: 'Five Modules',       sub: '5 plan topics',   desc: 'Complete 5 topic modules in your Practice Plan.',       icon: 'fact_check',     tone: 'silver', cur: planCount,     tgt: 5 },
    { id: 'prac-plan-8',   title: 'Eight Modules',      sub: '8 plan topics',   desc: 'Complete 8 topic modules in your Practice Plan.',       icon: 'fact_check',     tone: 'silver', cur: planCount,     tgt: 8 },
    { id: 'prac-plan-12',  title: 'Twelve Modules',     sub: '12 plan topics',  desc: 'Complete 12 topic modules in your Practice Plan.',      icon: 'verified',       tone: 'violet', cur: planCount,     tgt: 12 },
    { id: 'prac-plat-1',   title: 'Profile Linked',     sub: '1 platform',      desc: 'Connect 1 external coding platform to AlgoMind.',       icon: 'link',           tone: 'zinc',   cur: platformCount, tgt: 1 },
    { id: 'prac-plat-2',   title: 'Dual Sync',          sub: '2 platforms',     desc: 'Connect both LeetCode and Codeforces to AlgoMind.',     icon: 'sync',           tone: 'sage',   cur: platformCount, tgt: 2 },
    { id: 'prac-lc-10',    title: 'LeetCode Ten',       sub: '10 problems',     desc: 'Reach 10 solved problems with a linked profile.',       icon: 'code',           tone: 'zinc',   cur: platformCount ? totalSolved : 0, tgt: 10 },
    { id: 'prac-lc-50',    title: 'LeetCode Fifty',     sub: '50 problems',     desc: 'Reach 50 solved problems with a linked profile.',       icon: 'code',           tone: 'silver', cur: platformCount ? totalSolved : 0, tgt: 50 },
    { id: 'prac-lc-150',   title: 'Blind & Beyond',     sub: '150 problems',    desc: 'Reach 150 solved problems with a linked profile.',      icon: 'task_alt',       tone: 'sage',   cur: platformCount ? totalSolved : 0, tgt: 150 },
    { id: 'prac-lc-300',   title: 'Core Coverage',      sub: '300 problems',    desc: 'Reach 300 solved problems with a linked profile.',      icon: 'task_alt',       tone: 'violet', cur: platformCount ? totalSolved : 0, tgt: 300 },
    { id: 'prac-arena-1',  title: 'Arena First Run',    sub: '5 solved',        desc: 'Build momentum toward Arena coding sessions.',          icon: 'terminal',       tone: 'zinc',   cur: totalSolved,   tgt: 5 },
    { id: 'prac-arena-2',  title: 'Clean Submission',   sub: '20 solved',       desc: 'Complete 20 verified algorithmic solutions.',           icon: 'terminal',       tone: 'slate',  cur: totalSolved,   tgt: 20 },
    { id: 'prac-arena-3',  title: 'Dry Run Habit',      sub: '40 solved',       desc: 'Complete 40 solutions with structured testing.',        icon: 'bug_report',     tone: 'slate',  cur: totalSolved,   tgt: 40 },
    { id: 'prac-duel-1',   title: 'Challenger Ready',   sub: '1 contest/duel',  desc: 'Enter your first timed challenge or duel.',             icon: 'swords',         tone: 'amber',  cur: totalContests, tgt: 1 },
    { id: 'prac-duel-5',   title: 'Repeat Challenger',  sub: '5 contests',      desc: 'Compete across 5 timed challenge rounds.',              icon: 'swords',         tone: 'amber',  cur: totalContests, tgt: 5 },
    { id: 'prac-duel-15',  title: 'Seasoned Duelist',   sub: '15 contests',     desc: 'Complete 15 timed competitive sessions.',               icon: 'shield',         tone: 'silver', cur: totalContests, tgt: 15 },
    { id: 'prac-duel-30',  title: 'Steady Competitor',  sub: '30 contests',     desc: 'Complete 30 timed competitive sessions.',               icon: 'shield',         tone: 'violet', cur: totalContests, tgt: 30 },
    { id: 'prac-hab-3',    title: 'Three-Day Return',   sub: '3-day streak',    desc: 'Return to practice 3 days in a row.',                   icon: 'repeat',         tone: 'zinc',   cur: bestStreak,    tgt: 3 },
    { id: 'prac-hab-15',   title: 'Balanced Pace',      sub: '15-day streak',   desc: 'Sustain regular coding practice for 15 days.',          icon: 'repeat',         tone: 'amber',  cur: bestStreak,    tgt: 15 },
    { id: 'prac-hab-45',   title: 'Disciplined Block',  sub: '45-day streak',   desc: 'Sustain regular coding practice for 45 days.',          icon: 'event_available',tone: 'sage',   cur: bestStreak,    tgt: 45 },
    { id: 'prac-hab-120',  title: 'Long Horizon',       sub: '120-day streak',  desc: 'Keep solving consistently across 120 days.',            icon: 'event_available',tone: 'violet', cur: bestStreak,    tgt: 120 },
    { id: 'prac-milo',     title: 'Guided Learner',     sub: 'Active member',   desc: 'Use AlgoMind and MILO for structured review.',          icon: 'menu_book',      tone: 'silver', cur: 1,             tgt: 1 },
    { id: 'prac-allround', title: 'Well-Rounded',       sub: '100+ & 7d',       desc: 'Combine 100 solved problems with a 7-day streak.',      icon: 'stars',          tone: 'violet', cur: (totalSolved >= 100 && bestStreak >= 7) ? 1 : 0, tgt: 1 },
  ];

  practiceBadges.forEach((p) => {
    badges.push(makeBadge({
      id: p.id,
      category: 'Practice',
      title: p.title,
      subtitle: p.sub,
      description: p.desc,
      icon: p.icon,
      tone: p.tone,
      current: p.cur,
      target: p.tgt,
      earned: p.cur >= p.tgt,
      metricText: `${Math.min(p.cur, p.tgt)} / ${p.tgt}`,
    }));
  });

  return badges;
}
