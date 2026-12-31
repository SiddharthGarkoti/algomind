import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import TeachingMentorPanel from '../../components/plan/TeachingMentorPanel.jsx';
import MiloTutorPeek from '../../components/plan/MiloTutorPeek.jsx';

let CURRICULUM_CATEGORIES = ['All'];
let _catalogLoaded = false;
let _catalogPromise = null;

/* ══════════════════════════════════════════════════════════════════
   TOPIC LIBRARY — keyed by id.
   Each entry has: id, name, level, slugs (LC tag slugs that map here),
   nextId (what comes after mastery), theory, compulsory[], optional[]
   Problems include a `slug` field for LC verification.
══════════════════════════════════════════════════════════════════ */
const ALL_TOPICS = [
  /* ─── Dynamic Programming ─── */
  {
    id: 'dp-1', name: 'Dynamic Programming', level: 'Foundation',
    slugs: ['dynamic-programming'],
    nextId: 'dp-2',
    theory: {
      title: 'Breaking Big Problems Into Smaller Ones',
      body: `Dynamic Programming (DP) solves complex problems by breaking them into overlapping subproblems and storing results to avoid redundant work.

**Two key properties:** Optimal Substructure — an optimal solution builds from optimal sub-solutions. Overlapping Subproblems — the same subproblems recur.

**Two approaches:** Top-down (Memoization) caches recursive calls. Bottom-up (Tabulation) builds iteratively from base cases.

Start by asking: What is the state? What is the recurrence? What are the base cases?`,
      keyIdeas: ['Identify state variables', 'Write the recurrence', 'Handle base cases first', 'Optimize space if needed'],
    },
    compulsory: [
      { id: 'dp-1-a', title: 'Climbing Stairs', difficulty: 'Easy', platform: 'LeetCode', number: 70, slug: 'climbing-stairs', link: 'https://leetcode.com/problems/climbing-stairs/', hint: 'f(n) = f(n-1) + f(n-2). Fibonacci in disguise.', explanation: 'Keep two variables for previous two values — O(1) space.' },
      { id: 'dp-1-b', title: 'House Robber', difficulty: 'Easy', platform: 'LeetCode', number: 198, slug: 'house-robber', link: 'https://leetcode.com/problems/house-robber/', hint: 'At each house: rob it or skip it. dp[i] = max(dp[i-1], dp[i-2]+nums[i]).', explanation: 'Space-optimise with two variables. Classic 1D DP.' },
      { id: 'dp-1-c', title: 'Coin Change', difficulty: 'Medium', platform: 'LeetCode', number: 322, slug: 'coin-change', link: 'https://leetcode.com/problems/coin-change/', hint: 'dp[i] = min coins for amount i. Try every coin denomination.', explanation: 'dp[i] = min(dp[i-coin]+1) for each coin ≤ i. Init Infinity except dp[0]=0.' },
    ],
    optional: [
      { id: 'dp-1-d', title: 'Longest Increasing Subsequence', difficulty: 'Medium', platform: 'LeetCode', number: 300, slug: 'longest-increasing-subsequence', link: 'https://leetcode.com/problems/longest-increasing-subsequence/' },
      { id: 'dp-1-e', title: 'Edit Distance', difficulty: 'Hard', platform: 'LeetCode', number: 72, slug: 'edit-distance', link: 'https://leetcode.com/problems/edit-distance/' },
    ],
  },
  {
    id: 'dp-2', name: 'Advanced DP — 2D & Knapsack', level: 'Advanced',
    slugs: [],
    nextId: 'dp-3',
    theory: {
      title: 'Grid DP, Knapsack & Interval Patterns',
      body: `Once you master 1D DP, the next step is **2D DP** where the state requires two dimensions — classic examples include Unique Paths, Minimum Path Sum, and the 0/1 Knapsack.

**0/1 Knapsack:** For each item decide include or exclude. State: dp[i][w] = max value using first i items with capacity w.

**Interval DP:** Solve sub-intervals first (Burst Balloons, Matrix Chain). The state is dp[l][r].

**Grid DP:** Paths on a grid — movement constraints become recurrences.`,
      keyIdeas: ['2D state for two constraints', 'Knapsack include/exclude pattern', 'Interval DP: solve smaller intervals first', 'Rolling array to cut space'],
    },
    compulsory: [
      { id: 'dp-2-a', title: 'Unique Paths', difficulty: 'Medium', platform: 'LeetCode', number: 62, slug: 'unique-paths', link: 'https://leetcode.com/problems/unique-paths/', hint: 'dp[i][j] = paths from top-left to (i,j). Come from above or left.', explanation: 'dp[i][j] = dp[i-1][j] + dp[i][j-1]. Only one row needed.' },
      { id: 'dp-2-b', title: 'Partition Equal Subset Sum', difficulty: 'Medium', platform: 'LeetCode', number: 416, slug: 'partition-equal-subset-sum', link: 'https://leetcode.com/problems/partition-equal-subset-sum/', hint: '0/1 Knapsack variant. Can we pick a subset summing to total/2?', explanation: 'Boolean DP. dp[j] = true if sum j is achievable. Process items in reverse.' },
      { id: 'dp-2-c', title: 'Longest Common Subsequence', difficulty: 'Medium', platform: 'LeetCode', number: 1143, slug: 'longest-common-subsequence', link: 'https://leetcode.com/problems/longest-common-subsequence/', hint: 'If chars match, dp[i][j] = 1+dp[i-1][j-1]. Else max of up/left.', explanation: 'Classic 2D DP. Can reduce to O(n) space with rolling array.' },
    ],
    optional: [
      { id: 'dp-2-d', title: 'Burst Balloons', difficulty: 'Hard', platform: 'LeetCode', number: 312, slug: 'burst-balloons', link: 'https://leetcode.com/problems/burst-balloons/' },
      { id: 'dp-2-e', title: 'Distinct Subsequences', difficulty: 'Hard', platform: 'LeetCode', number: 115, slug: 'distinct-subsequences', link: 'https://leetcode.com/problems/distinct-subsequences/' },
    ],
  },
  {
    id: 'dp-3', name: 'Expert DP — State Machines & Trees', level: 'Expert',
    slugs: [],
    nextId: null,
    theory: {
      title: 'State Machines, Tree DP & Bitmask DP',
      body: `Expert-level DP uses more complex state representations.

**State Machine DP:** Best Time to Buy/Sell Stock series — model holding/not-holding as states. Transitions encode buy/sell/cooldown actions.

**Tree DP:** Post-order traversal where dp values flow from children to parents. Used in diameter, max path sum, and tree coloring problems.

**Bitmask DP:** Subset enumeration with dp[mask] representing processed elements. O(2^n · n) — feasible for n ≤ 20.`,
      keyIdeas: ['State machine: model transitions explicitly', 'Tree DP: bottom-up via DFS', 'Bitmask for subset states', 'Profile DP for grid tiling'],
    },
    compulsory: [
      { id: 'dp-3-a', title: 'Best Time to Buy and Sell Stock with Cooldown', difficulty: 'Medium', platform: 'LeetCode', number: 309, slug: 'best-time-to-buy-and-sell-stock-with-cooldown', link: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock-with-cooldown/', hint: 'Three states: held, sold, rest. Transition at each day.', explanation: 'held[i]=max(held[i-1], rest[i-1]-price). sold[i]=held[i-1]+price. rest[i]=max(rest[i-1],sold[i-1]).' },
      { id: 'dp-3-b', title: 'House Robber III', difficulty: 'Medium', platform: 'LeetCode', number: 337, slug: 'house-robber-iii', link: 'https://leetcode.com/problems/house-robber-iii/', hint: 'Tree DP. For each node return [rob_this, skip_this] from DFS.', explanation: 'Post-order DFS. rob=node.val+l[1]+r[1]. skip=max(l)+max(r).' },
      { id: 'dp-3-c', title: 'Minimum Cost to Connect All Points', difficulty: 'Medium', platform: 'LeetCode', number: 1584, slug: 'min-cost-to-connect-points', link: 'https://leetcode.com/problems/min-cost-to-connect-points/', hint: 'Prim\'s MST or Kruskal. This is a graph problem disguised.', explanation: 'Prim\'s with O(n²) is fine here. Pick the nearest unvisited point each step.' },
    ],
    optional: [
      { id: 'dp-3-d', title: 'Traveling Salesman (Bitmask DP)', difficulty: 'Hard', platform: 'LeetCode', number: 847, slug: 'shortest-path-visiting-all-nodes', link: 'https://leetcode.com/problems/shortest-path-visiting-all-nodes/' },
    ],
  },

  /* ─── Arrays ─── */
  {
    id: 'arrays-1', name: 'Arrays & Prefix Sum', level: 'Foundation',
    slugs: ['array'],
    nextId: 'arrays-2',
    theory: {
      title: 'The Bedrock of DSA — Arrays',
      body: `Arrays are the most fundamental data structure. Mastering arrays means mastering **index manipulation**, **prefix sums**, and **in-place tricks**.

**Prefix Sum:** precompute cumulative sums so any subarray sum is O(1). prefix[i] = prefix[i-1] + nums[i-1]. subarray(l,r) = prefix[r] - prefix[l-1].

**Two Pointers:** Use left and right pointers moving inward or same-direction for sorted arrays and sliding windows.

**Kadane's Algorithm:** Max subarray in O(n). maxEnd = max(num, maxEnd+num); ans = max(ans, maxEnd).`,
      keyIdeas: ['Prefix sum for O(1) range queries', 'Two pointers for sorted arrays', 'Kadane for max subarray', 'In-place rotation tricks'],
    },
    compulsory: [
      { id: 'arr-1-a', title: 'Maximum Subarray', difficulty: 'Medium', platform: 'LeetCode', number: 53, slug: 'maximum-subarray', link: 'https://leetcode.com/problems/maximum-subarray/', hint: 'Kadane\'s: track max ending here. Reset if negative.', explanation: 'maxEnd = max(num, maxEnd+num). O(n) time, O(1) space.' },
      { id: 'arr-1-b', title: 'Product of Array Except Self', difficulty: 'Medium', platform: 'LeetCode', number: 238, slug: 'product-of-array-except-self', link: 'https://leetcode.com/problems/product-of-array-except-self/', hint: 'Left prefix products, then right suffix in a second pass. No division.', explanation: 'Two passes. res[i]=leftProduct[i]*rightProduct[i] in O(n), O(1) extra.' },
      { id: 'arr-1-c', title: 'Subarray Sum Equals K', difficulty: 'Medium', platform: 'LeetCode', number: 560, slug: 'subarray-sum-equals-k', link: 'https://leetcode.com/problems/subarray-sum-equals-k/', hint: 'prefix[i]-prefix[j]=k → look for prefix[i]-k in a hashmap.', explanation: 'HashMap counts prefix sums seen so far. O(n) time.' },
    ],
    optional: [
      { id: 'arr-1-d', title: 'Rotate Array', difficulty: 'Medium', platform: 'LeetCode', number: 189, slug: 'rotate-array', link: 'https://leetcode.com/problems/rotate-array/' },
      { id: 'arr-1-e', title: 'Find Minimum in Rotated Sorted Array', difficulty: 'Medium', platform: 'LeetCode', number: 153, slug: 'find-minimum-in-rotated-sorted-array', link: 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/' },
    ],
  },
  {
    id: 'arrays-2', name: 'Advanced Arrays — Sorting & Intervals', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Sorting Tricks, Merge Intervals & Matrix',
      body: `Advanced array problems often involve **custom sorting**, **interval merging**, and **2D matrix traversal**.

**Merge Intervals:** Sort by start, then greedily merge overlapping intervals. A classic greedy pattern.

**Matrix Traversal:** Spiral order, diagonal traversal, and in-place rotation all follow clear index patterns.

**Sorting-based tricks:** Dutch National Flag (3-way partition), Custom sort comparators, and Counting Sort for bounded ranges.`,
      keyIdeas: ['Sort intervals by start, merge greedily', 'Matrix spiral: simulate boundaries', 'Dutch flag: 3-way partition', 'Counting sort for bounded values'],
    },
    compulsory: [
      { id: 'arr-2-a', title: 'Merge Intervals', difficulty: 'Medium', platform: 'LeetCode', number: 56, slug: 'merge-intervals', link: 'https://leetcode.com/problems/merge-intervals/', hint: 'Sort by start. If cur.start <= prev.end, merge by updating end.', explanation: 'Sort + single pass greedy merge. O(n log n).' },
      { id: 'arr-2-b', title: 'Sort Colors', difficulty: 'Medium', platform: 'LeetCode', number: 75, slug: 'sort-colors', link: 'https://leetcode.com/problems/sort-colors/', hint: 'Dutch National Flag: lo/mid/hi pointers. One pass.', explanation: 'lo=mid=0, hi=n-1. Swap and advance based on nums[mid].' },
      { id: 'arr-2-c', title: 'Spiral Matrix', difficulty: 'Medium', platform: 'LeetCode', number: 54, slug: 'spiral-matrix', link: 'https://leetcode.com/problems/spiral-matrix/', hint: 'Shrink boundaries: top, bottom, left, right. Process edge, then move boundary in.', explanation: 'Four loops per layer. O(m*n) time.' },
    ],
    optional: [
      { id: 'arr-2-d', title: 'First Missing Positive', difficulty: 'Hard', platform: 'LeetCode', number: 41, slug: 'first-missing-positive', link: 'https://leetcode.com/problems/first-missing-positive/' },
    ],
  },

  /* ─── Graphs ─── */
  {
    id: 'graphs-1', name: 'Graphs & BFS/DFS', level: 'Foundation',
    slugs: ['graph', 'depth-first-search', 'breadth-first-search'],
    nextId: 'graphs-2',
    theory: {
      title: 'Navigating Connections — BFS, DFS & Beyond',
      body: `A graph is nodes connected by edges. **BFS** explores level by level using a queue — finds shortest path in unweighted graphs. **DFS** dives deep using a stack or recursion — great for connectivity, cycles, and topological sort.

**Always track visited nodes** to prevent infinite loops. Use a boolean array or Set.

**Key representations:** Adjacency List (space-efficient) and Adjacency Matrix (O(1) edge lookup).

For weighted shortest paths, use **Dijkstra's algorithm** with a min-heap.`,
      keyIdeas: ['BFS = shortest path (unweighted)', 'DFS = connectivity & cycles', 'Always mark visited first', 'Multi-source BFS for simultaneous starts'],
    },
    compulsory: [
      { id: 'g-1-a', title: 'Number of Islands', difficulty: 'Medium', platform: 'LeetCode', number: 200, slug: 'number-of-islands', link: 'https://leetcode.com/problems/number-of-islands/', hint: 'DFS/BFS from each unvisited land cell. Flood-fill to mark the whole island.', explanation: 'Increment count on each DFS start. Set visited cells to \'0\'.' },
      { id: 'g-1-b', title: 'Rotting Oranges', difficulty: 'Medium', platform: 'LeetCode', number: 994, slug: 'rotting-oranges', link: 'https://leetcode.com/problems/rotting-oranges/', hint: 'Multi-source BFS from all rotten oranges simultaneously. Time = BFS levels.', explanation: 'Seed queue with all rotten cells. Each BFS level = 1 minute.' },
      { id: 'g-1-c', title: 'Course Schedule', difficulty: 'Medium', platform: 'LeetCode', number: 207, slug: 'course-schedule', link: 'https://leetcode.com/problems/course-schedule/', hint: 'Detect cycle in directed graph. DFS with 3 colors: unvisited/in-stack/done.', explanation: 'Topological sort or cycle detection via DFS. Kahn\'s BFS also works.' },
    ],
    optional: [
      { id: 'g-1-d', title: 'Clone Graph', difficulty: 'Medium', platform: 'LeetCode', number: 133, slug: 'clone-graph', link: 'https://leetcode.com/problems/clone-graph/' },
      { id: 'g-1-e', title: 'Word Ladder', difficulty: 'Hard', platform: 'LeetCode', number: 127, slug: 'word-ladder', link: 'https://leetcode.com/problems/word-ladder/' },
    ],
  },
  {
    id: 'graphs-2', name: 'Advanced Graphs — Dijkstra & Union Find', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Weighted Graphs, Shortest Paths & Union-Find',
      body: `**Dijkstra's Algorithm:** Greedy shortest path in weighted graphs. Use a min-heap priority queue. O((V+E) log V).

**Bellman-Ford:** Handles negative weights. Relax all edges V-1 times. Detects negative cycles.

**Union-Find (DSU):** Efficiently tracks connected components. Path compression + rank union gives nearly O(1) per operation.

**Minimum Spanning Tree:** Kruskal's (sort edges + DSU) or Prim's (greedy + heap).`,
      keyIdeas: ['Dijkstra = greedy with min-heap', 'Union-Find with path compression', 'Kruskal\'s = sort edges + DSU', 'Bellman-Ford for negative weights'],
    },
    compulsory: [
      { id: 'g-2-a', title: 'Network Delay Time', difficulty: 'Medium', platform: 'LeetCode', number: 743, slug: 'network-delay-time', link: 'https://leetcode.com/problems/network-delay-time/', hint: 'Dijkstra from source node. Answer is max dist among all reachable nodes.', explanation: 'Min-heap (dist, node). Relax neighbors. O((V+E) log V).' },
      { id: 'g-2-b', title: 'Number of Connected Components', difficulty: 'Medium', platform: 'LeetCode', number: 323, slug: 'number-of-connected-components-in-an-undirected-graph', link: 'https://leetcode.com/problems/number-of-connected-components-in-an-undirected-graph/', hint: 'Union-Find: merge edges. Count distinct roots.', explanation: 'DSU with path compression. Count components where parent[i] == i.' },
      { id: 'g-2-c', title: 'Redundant Connection', difficulty: 'Medium', platform: 'LeetCode', number: 684, slug: 'redundant-connection', link: 'https://leetcode.com/problems/redundant-connection/', hint: 'Add edges one by one. The first edge that joins two already-connected nodes is redundant.', explanation: 'Union-Find. If find(u)==find(v) before union, return [u,v].' },
    ],
    optional: [
      { id: 'g-2-d', title: 'Cheapest Flights Within K Stops', difficulty: 'Medium', platform: 'LeetCode', number: 787, slug: 'find-the-cheapest-flights-within-k-stops', link: 'https://leetcode.com/problems/find-the-cheapest-flights-within-k-stops/' },
    ],
  },

  /* ─── Binary Search ─── */
  {
    id: 'bsearch-1', name: 'Binary Search', level: 'Foundation',
    slugs: ['binary-search'],
    nextId: 'bsearch-2',
    theory: {
      title: 'Divide and Conquer on Sorted Data',
      body: `Binary search cuts the search space in half each step — O(log n). The classic template:

**left = 0, right = n-1. while left ≤ right: mid = left+(right-left)/2**

The trick is in the boundary update. For "find first true" problems, use **left = mid+1** when condition is false, **right = mid** when true.

**Binary search on answer:** If the answer has a monotone property (e.g., "is X feasible?"), binary search on the answer range directly.`,
      keyIdeas: ['left+(right-left)/2 avoids overflow', 'Know when to use ≤ vs <', 'Binary search on answer value', 'Monotone condition = searchable'],
    },
    compulsory: [
      { id: 'bs-1-a', title: 'Binary Search', difficulty: 'Easy', platform: 'LeetCode', number: 704, slug: 'binary-search', link: 'https://leetcode.com/problems/binary-search/', hint: 'Standard template. Compare mid to target. Shrink left or right.', explanation: 'while(l<=r): mid=l+(r-l)/2. if nums[mid]==target return mid. Else shrink.' },
      { id: 'bs-1-b', title: 'Search in Rotated Sorted Array', difficulty: 'Medium', platform: 'LeetCode', number: 33, slug: 'search-in-rotated-sorted-array', link: 'https://leetcode.com/problems/search-in-rotated-sorted-array/', hint: 'One half is always sorted. Check which half and whether target falls in it.', explanation: 'At each step determine sorted half, check if target is in it, then shrink accordingly.' },
      { id: 'bs-1-c', title: 'Koko Eating Bananas', difficulty: 'Medium', platform: 'LeetCode', number: 875, slug: 'koko-eating-bananas', link: 'https://leetcode.com/problems/koko-eating-bananas/', hint: 'Binary search on eating speed k. Check if speed k finishes all piles in h hours.', explanation: 'Binary search on answer [1, max(piles)]. O(n log max) total.' },
    ],
    optional: [
      { id: 'bs-1-d', title: 'Find Peak Element', difficulty: 'Medium', platform: 'LeetCode', number: 162, slug: 'find-peak-element', link: 'https://leetcode.com/problems/find-peak-element/' },
      { id: 'bs-1-e', title: 'Median of Two Sorted Arrays', difficulty: 'Hard', platform: 'LeetCode', number: 4, slug: 'median-of-two-sorted-arrays', link: 'https://leetcode.com/problems/median-of-two-sorted-arrays/' },
    ],
  },
  {
    id: 'bsearch-2', name: 'Advanced Binary Search on Answer', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Binary Search on Answer & Matrix Search',
      body: `The most powerful application of binary search is **searching on the answer space** rather than array indices.

Recognize the pattern: "minimize the maximum" or "maximize the minimum" almost always means binary search on the answer.

**Feasibility function:** Define check(x) = "is answer x achievable?" If it's monotone (once true, always true), binary search on x.

**2D Binary Search:** Sorted matrix problems — use coordinate-based elimination (Staircase Search) in O(m+n).`,
      keyIdeas: ['Minimize-max / maximize-min = binary search answer', 'Write check() function first', 'Staircase search for 2D matrices', 'Parametric search applications'],
    },
    compulsory: [
      { id: 'bs-2-a', title: 'Capacity to Ship Packages Within D Days', difficulty: 'Medium', platform: 'LeetCode', number: 1011, slug: 'capacity-to-ship-packages-within-d-days', link: 'https://leetcode.com/problems/capacity-to-ship-packages-within-d-days/', hint: 'Binary search on capacity. Check if given capacity ships all in D days.', explanation: 'lo=max(weights), hi=sum(weights). Greedy simulation for check().' },
      { id: 'bs-2-b', title: 'Minimize Maximum Distance to Gas Station', difficulty: 'Hard', platform: 'LeetCode', number: 774, slug: 'minimize-max-distance-to-gas-station', link: 'https://leetcode.com/problems/minimize-max-distance-to-gas-station/', hint: 'Binary search on the max distance. Check how many stations needed for that max distance.', explanation: 'Floating-point binary search. Each gap ceil(gap/ans)-1 extra stations.' },
      { id: 'bs-2-c', title: 'Search a 2D Matrix II', difficulty: 'Medium', platform: 'LeetCode', number: 240, slug: 'search-a-2d-matrix-ii', link: 'https://leetcode.com/problems/search-a-2d-matrix-ii/', hint: 'Start top-right. Go left if too big, go down if too small.', explanation: 'Staircase search. O(m+n). Each step eliminates a row or column.' },
    ],
    optional: [
      { id: 'bs-2-d', title: 'Split Array Largest Sum', difficulty: 'Hard', platform: 'LeetCode', number: 410, slug: 'split-array-largest-sum', link: 'https://leetcode.com/problems/split-array-largest-sum/' },
    ],
  },

  /* ─── Bit Manipulation ─── */
  {
    id: 'bits-1', name: 'Bit Manipulation', level: 'Foundation',
    slugs: ['bit-manipulation'],
    nextId: 'bits-2',
    theory: {
      title: 'Working Directly With Binary',
      body: `Bit manipulation operates on integers at the binary level. It unlocks O(1) or O(log n) solutions.

**Core operators:** AND (&) masks bits, OR (|) sets bits, XOR (^) toggles/cancels, NOT (~) flips. Left shift (<<) = multiply by 2, Right shift (>>) = divide by 2.

**Signature tricks:** n & (n-1) clears the lowest set bit — count set bits or check power of 2. XOR of a number with itself = 0 — find the single non-duplicate in O(n), O(1).`,
      keyIdeas: ['n & (n-1) clears lowest bit', 'XOR cancels duplicates', 'Shift = multiply/divide by 2', 'Masking extracts specific bits'],
    },
    compulsory: [
      { id: 'b-1-a', title: 'Number of 1 Bits', difficulty: 'Easy', platform: 'LeetCode', number: 191, slug: 'number-of-1-bits', link: 'https://leetcode.com/problems/number-of-1-bits/', hint: 'n & (n-1) removes the lowest set bit. Count iterations.', explanation: 'while(n): count++; n=n&(n-1). O(set bits) time.' },
      { id: 'b-1-b', title: 'Single Number', difficulty: 'Easy', platform: 'LeetCode', number: 136, slug: 'single-number', link: 'https://leetcode.com/problems/single-number/', hint: 'XOR all elements. Pairs cancel (a^a=0). Lone element remains.', explanation: 'nums.reduce((acc,n)=>acc^n,0). O(n) time, O(1) space.' },
      { id: 'b-1-c', title: 'Sum of Two Integers', difficulty: 'Medium', platform: 'LeetCode', number: 371, slug: 'sum-of-two-integers', link: 'https://leetcode.com/problems/sum-of-two-integers/', hint: 'XOR = sum without carry. AND<<1 = carry. Repeat until carry is 0.', explanation: 'while(b): carry=(a&b)<<1; a=a^b; b=carry. return a.' },
    ],
    optional: [
      { id: 'b-1-d', title: 'Reverse Bits', difficulty: 'Easy', platform: 'LeetCode', number: 190, slug: 'reverse-bits', link: 'https://leetcode.com/problems/reverse-bits/' },
      { id: 'b-1-e', title: 'Missing Number', difficulty: 'Easy', platform: 'LeetCode', number: 268, slug: 'missing-number', link: 'https://leetcode.com/problems/missing-number/' },
    ],
  },
  {
    id: 'bits-2', name: 'Advanced Bit Tricks & Bitmask', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Bitmask DP & Advanced Tricks',
      body: `Advanced bit manipulation unlocks **bitmask DP** and sophisticated tricks.

**Bitmask DP:** State = a bitmask of which elements are "used". dp[mask] where mask has bit i set if element i is used. Useful for subset enumeration problems when n ≤ 20.

**Useful tricks:** (mask >> i) & 1 checks bit i. mask | (1<<i) sets bit i. mask & ~(1<<i) clears bit i. mask & (mask-1) removes lowest set bit. Iterating all submasks: for(sub=mask; sub>0; sub=(sub-1)&mask).`,
      keyIdeas: ['Enumerate subsets: O(3^n) total', 'mask & (mask-1) for subset tricks', 'Bitmask DP for assignment problems', 'Popcount for Hamming distance'],
    },
    compulsory: [
      { id: 'b-2-a', title: 'Counting Bits', difficulty: 'Easy', platform: 'LeetCode', number: 338, slug: 'counting-bits', link: 'https://leetcode.com/problems/counting-bits/', hint: 'dp[i] = dp[i >> 1] + (i & 1). Built on previously computed values.', explanation: 'One pass, O(n). The MSB trick: dp[i] = dp[i & (i-1)] + 1 also works.' },
      { id: 'b-2-b', title: 'Single Number II', difficulty: 'Medium', platform: 'LeetCode', number: 137, slug: 'single-number-ii', link: 'https://leetcode.com/problems/single-number-ii/', hint: 'Count bits modulo 3. The unique number contributes 1 or 2 to each bit position.', explanation: 'ones = (ones ^ n) & ~twos. twos = (twos ^ n) & ~ones. O(n) O(1).' },
      { id: 'b-2-c', title: 'Shortest Path to Get All Keys', difficulty: 'Hard', platform: 'LeetCode', number: 864, slug: 'shortest-path-to-get-all-keys', link: 'https://leetcode.com/problems/shortest-path-to-get-all-keys/', hint: 'BFS with state = (row, col, keys_bitmask). Keys collected = bits set.', explanation: 'State space O(m*n*2^k). BFS guarantees shortest path.' },
    ],
    optional: [
      { id: 'b-2-d', title: 'Maximum XOR of Two Numbers in an Array', difficulty: 'Medium', platform: 'LeetCode', number: 421, slug: 'maximum-xor-of-two-numbers-in-an-array', link: 'https://leetcode.com/problems/maximum-xor-of-two-numbers-in-an-array/' },
    ],
  },

  /* ─── Two Pointers / Sliding Window ─── */
  {
    id: 'twoptr-1', name: 'Two Pointers & Sliding Window', level: 'Foundation',
    slugs: ['two-pointers', 'sliding-window'],
    nextId: 'twoptr-2',
    theory: {
      title: 'Smart Traversal With Two Pointers',
      body: `Two-pointer techniques eliminate nested loops by using two indices that move intelligently.

**Opposite-direction:** left starts at 0, right at end. Squeeze inward — useful for sorted arrays (Two Sum II, Container With Most Water).

**Same-direction (sliding window):** Both pointers move forward. Expand right to find valid windows, shrink left to optimize. Classic: minimum window substring, longest substring without repeating characters.

**Key insight:** Every element enters and exits the window at most once → O(n) total.`,
      keyIdeas: ['Opposite pointers for sorted data', 'Sliding window: expand right, shrink left', 'Track window state with a hash map', 'O(n) not O(n²) — linear scan'],
    },
    compulsory: [
      { id: 'tp-1-a', title: 'Two Sum II', difficulty: 'Medium', platform: 'LeetCode', number: 167, slug: 'two-sum-ii-input-array-is-sorted', link: 'https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/', hint: 'Sorted input. Start l=0, r=end. Move based on sum vs target.', explanation: 'If sum<target: l++. If sum>target: r--. O(n) time O(1) space.' },
      { id: 'tp-1-b', title: 'Longest Substring Without Repeating Characters', difficulty: 'Medium', platform: 'LeetCode', number: 3, slug: 'longest-substring-without-repeating-characters', link: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', hint: 'Sliding window. Expand right, shrink left when duplicate found.', explanation: 'HashMap stores last index. Move left past the duplicate.' },
      { id: 'tp-1-c', title: 'Container With Most Water', difficulty: 'Medium', platform: 'LeetCode', number: 11, slug: 'container-with-most-water', link: 'https://leetcode.com/problems/container-with-most-water/', hint: 'Two pointers. Always move the shorter line inward — only it can improve.', explanation: 'area = min(h[l],h[r])*(r-l). Move shorter pointer. O(n).' },
    ],
    optional: [
      { id: 'tp-1-d', title: '3Sum', difficulty: 'Medium', platform: 'LeetCode', number: 15, slug: '3sum', link: 'https://leetcode.com/problems/3sum/' },
      { id: 'tp-1-e', title: 'Minimum Window Substring', difficulty: 'Hard', platform: 'LeetCode', number: 76, slug: 'minimum-window-substring', link: 'https://leetcode.com/problems/minimum-window-substring/' },
    ],
  },
  {
    id: 'twoptr-2', name: 'Advanced Sliding Window', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Monotonic Deques & Variable Window Patterns',
      body: `Advanced sliding window uses a **monotonic deque** to track max/min in O(1) per step.

**Monotonic Deque:** Keep indices in decreasing (or increasing) order of value. Front always holds the window's max. O(n) total because each index enters/exits once.

**Atmost K pattern:** count(atmost K) - count(atmost K-1) = count(exactly K). Transforms "exactly K" problems into two "atmost K" passes.

**Fixed window:** Some problems fix the window size. Use a deque to track max/min as window slides.`,
      keyIdeas: ['Monotonic deque for window max/min', 'Atmost(k) - atmost(k-1) = exactly(k)', 'Deque stores indices, not values', 'Front = window max/min, purge stale indices'],
    },
    compulsory: [
      { id: 'tp-2-a', title: 'Sliding Window Maximum', difficulty: 'Hard', platform: 'LeetCode', number: 239, slug: 'sliding-window-maximum', link: 'https://leetcode.com/problems/sliding-window-maximum/', hint: 'Monotonic decreasing deque. Front = window max. Remove elements outside window from front.', explanation: 'Deque stores indices. Purge front if out of window. Purge back if smaller than cur.' },
      { id: 'tp-2-b', title: 'Fruit Into Baskets', difficulty: 'Medium', platform: 'LeetCode', number: 904, slug: 'fruit-into-baskets', link: 'https://leetcode.com/problems/fruit-into-baskets/', hint: 'Max length subarray with at most 2 distinct values. Sliding window with a frequency map.', explanation: 'Expand right, shrink left when distinct > 2. Track counts.' },
      { id: 'tp-2-c', title: 'Longest Repeating Character Replacement', difficulty: 'Medium', platform: 'LeetCode', number: 424, slug: 'longest-repeating-character-replacement', link: 'https://leetcode.com/problems/longest-repeating-character-replacement/', hint: 'Window is valid if (len - maxCount) <= k. Expand, shrink, track maxCount.', explanation: 'maxCount only ever increases or stays — allows O(n) shrinking.' },
    ],
    optional: [
      { id: 'tp-2-d', title: 'Subarrays with K Different Integers', difficulty: 'Hard', platform: 'LeetCode', number: 992, slug: 'subarrays-with-k-different-integers', link: 'https://leetcode.com/problems/subarrays-with-k-different-integers/' },
    ],
  },

  /* ─── Trees ─── */
  {
    id: 'trees-1', name: 'Binary Trees & Traversal', level: 'Foundation',
    slugs: ['tree', 'binary-tree'],
    nextId: 'trees-2',
    theory: {
      title: 'Trees — Recursive Thinking at Its Best',
      body: `Binary trees are the natural home of recursive algorithms. Master the three DFS traversals first: **inorder (left-root-right)**, **preorder (root-left-right)**, **postorder (left-right-root)**.

**BFS (level-order):** Queue-based. Process level by level.

**Key recursive pattern:** Solve(node) = combine(Solve(left), Solve(right), node.val). Most tree problems follow this exactly.

**Height/Depth:** Height = 1 + max(height(left), height(right)). Check balance by comparing heights.`,
      keyIdeas: ['Recursive DFS = natural fit', 'Inorder of BST = sorted sequence', 'Height computed bottom-up', 'Level-order via BFS queue'],
    },
    compulsory: [
      { id: 'tr-1-a', title: 'Maximum Depth of Binary Tree', difficulty: 'Easy', platform: 'LeetCode', number: 104, slug: 'maximum-depth-of-binary-tree', link: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/', hint: '1 + max(depth(left), depth(right)). Base: null → 0.', explanation: 'Classic recursion. Two lines. DFS naturally.' },
      { id: 'tr-1-b', title: 'Binary Tree Level Order Traversal', difficulty: 'Medium', platform: 'LeetCode', number: 102, slug: 'binary-tree-level-order-traversal', link: 'https://leetcode.com/problems/binary-tree-level-order-traversal/', hint: 'BFS with a queue. For each level, process all nodes before moving to next.', explanation: 'Track level size at the start of each BFS iteration.' },
      { id: 'tr-1-c', title: 'Validate Binary Search Tree', difficulty: 'Medium', platform: 'LeetCode', number: 98, slug: 'validate-binary-search-tree', link: 'https://leetcode.com/problems/validate-binary-search-tree/', hint: 'Pass valid range [min, max] to each node. Tighten on descent.', explanation: 'validate(node, min, max). Left: max=node.val. Right: min=node.val.' },
    ],
    optional: [
      { id: 'tr-1-d', title: 'Lowest Common Ancestor', difficulty: 'Medium', platform: 'LeetCode', number: 236, slug: 'lowest-common-ancestor-of-a-binary-tree', link: 'https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/' },
      { id: 'tr-1-e', title: 'Path Sum', difficulty: 'Easy', platform: 'LeetCode', number: 112, slug: 'path-sum', link: 'https://leetcode.com/problems/path-sum/' },
    ],
  },
  {
    id: 'trees-2', name: 'Advanced Trees — BST & Trie', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'BST Operations, Trie & Segment Tree Intro',
      body: `**BST properties:** In-order traversal gives sorted sequence. Search/Insert/Delete are O(h) — O(log n) for balanced trees.

**Trie (Prefix Tree):** Each node represents a character. Efficient for prefix search, autocomplete, and word existence in O(word length).

**Segment Tree:** Range query & point update in O(log n). Build in O(n). Essential for competitive programming with range problems.`,
      keyIdeas: ['BST inorder = sorted array', 'Trie: O(L) search where L = word length', 'Kth smallest in BST: inorder traversal', 'Segment tree for range sum/min/max queries'],
    },
    compulsory: [
      { id: 'tr-2-a', title: 'Kth Smallest Element in a BST', difficulty: 'Medium', platform: 'LeetCode', number: 230, slug: 'kth-smallest-element-in-a-bst', link: 'https://leetcode.com/problems/kth-smallest-element-in-a-bst/', hint: 'Inorder traversal gives sorted order. Count k nodes.', explanation: 'Iterative inorder with a stack. Stop when count == k.' },
      { id: 'tr-2-b', title: 'Implement Trie (Prefix Tree)', difficulty: 'Medium', platform: 'LeetCode', number: 208, slug: 'implement-trie-prefix-tree', link: 'https://leetcode.com/problems/implement-trie-prefix-tree/', hint: 'Node has children[26] and isEnd flag. Insert: create path. Search: follow path.', explanation: 'insert/search/startsWith all traverse the trie node by node.' },
      { id: 'tr-2-c', title: 'Binary Search Tree Iterator', difficulty: 'Medium', platform: 'LeetCode', number: 173, slug: 'binary-search-tree-iterator', link: 'https://leetcode.com/problems/binary-search-tree-iterator/', hint: 'Use a stack to simulate inorder traversal lazily.', explanation: 'Push all left nodes to stack on init. next() pops, then pushes right subtree\'s lefts.' },
    ],
    optional: [
      { id: 'tr-2-d', title: 'Word Search II', difficulty: 'Hard', platform: 'LeetCode', number: 212, slug: 'word-search-ii', link: 'https://leetcode.com/problems/word-search-ii/' },
    ],
  },

  /* ─── Greedy ─── */
  {
    id: 'greedy-1', name: 'Greedy Algorithms', level: 'Foundation',
    slugs: ['greedy'],
    nextId: 'greedy-2',
    theory: {
      title: 'Making Locally Optimal Choices',
      body: `A greedy algorithm makes the **locally optimal choice** at each step, hoping to reach a globally optimal solution.

**When does greedy work?** Problems with the "greedy choice property" and "optimal substructure". The key question: "Does picking the best local choice ever lead us away from the global optimum?"

**Common patterns:** Activity Selection (pick earliest finish time), Fractional Knapsack (best value/weight ratio), Huffman Coding.

**Proof by exchange argument:** Show that swapping any greedy choice for a non-greedy one never improves the solution.`,
      keyIdeas: ['Greedy works when locally optimal = globally optimal', 'Sort + sweep is a common pattern', 'Exchange argument to prove correctness', 'Interval scheduling: sort by end time'],
    },
    compulsory: [
      { id: 'gr-1-a', title: 'Jump Game', difficulty: 'Medium', platform: 'LeetCode', number: 55, slug: 'jump-game', link: 'https://leetcode.com/problems/jump-game/', hint: 'Track max reachable index. If current index > max reachable, return false.', explanation: 'maxReach = max(maxReach, i+nums[i]). If i>maxReach: return false.' },
      { id: 'gr-1-b', title: 'Gas Station', difficulty: 'Medium', platform: 'LeetCode', number: 134, slug: 'gas-station', link: 'https://leetcode.com/problems/gas-station/', hint: 'If total gas >= total cost, a solution exists. Start from the point after the lowest prefix sum.', explanation: 'Track total and current tank. Reset start when current < 0.' },
      { id: 'gr-1-c', title: 'Partition Labels', difficulty: 'Medium', platform: 'LeetCode', number: 763, slug: 'partition-labels', link: 'https://leetcode.com/problems/partition-labels/', hint: 'Last occurrence of each char. Extend partition end as you scan.', explanation: 'end = max(end, lastIndex[c]). When i==end, close partition.' },
    ],
    optional: [
      { id: 'gr-1-d', title: 'Jump Game II', difficulty: 'Medium', platform: 'LeetCode', number: 45, slug: 'jump-game-ii', link: 'https://leetcode.com/problems/jump-game-ii/' },
      { id: 'gr-1-e', title: 'Task Scheduler', difficulty: 'Medium', platform: 'LeetCode', number: 621, slug: 'task-scheduler', link: 'https://leetcode.com/problems/task-scheduler/' },
    ],
  },
  {
    id: 'greedy-2', name: 'Advanced Greedy — Intervals & Heap', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Interval Greedy & Heap-Based Greedy',
      body: `Advanced greedy often combines with **heaps** or complex **interval manipulation**.

**Heap-based greedy:** Use a priority queue to always pick the best available item. Examples: Dijkstra, Prim's MST, Task Scheduling.

**Meeting Rooms pattern:** Sort by start time, use a min-heap of end times to check overlap. Classical O(n log n) solution.

**"Greedy from both ends":** Sometimes scanning from right or from a specific direction reveals a cleaner solution.`,
      keyIdeas: ['Min-heap to track earliest endings', 'Sort by start + min-heap of ends for rooms', 'Greedy direction matters — try both', 'Sweep line for overlapping intervals'],
    },
    compulsory: [
      { id: 'gr-2-a', title: 'Meeting Rooms II', difficulty: 'Medium', platform: 'LeetCode', number: 253, slug: 'meeting-rooms-ii', link: 'https://leetcode.com/problems/meeting-rooms-ii/', hint: 'Sort by start. Min-heap of end times. If heap.min ≤ start, reuse room. Else add room.', explanation: 'Heap size = number of rooms needed. O(n log n).' },
      { id: 'gr-2-b', title: 'Reorganize String', difficulty: 'Medium', platform: 'LeetCode', number: 767, slug: 'reorganize-string', link: 'https://leetcode.com/problems/reorganize-string/', hint: 'Max-heap by count. Alternate the most frequent char with second most.', explanation: 'Pop two chars, append, decrement, push back if count > 0.' },
      { id: 'gr-2-c', title: 'Non-overlapping Intervals', difficulty: 'Medium', platform: 'LeetCode', number: 435, slug: 'non-overlapping-intervals', link: 'https://leetcode.com/problems/non-overlapping-intervals/', hint: 'Sort by end. Greedy keep: if start >= lastEnd, keep it. Otherwise remove.', explanation: 'Minimum removals = n - maximum kept. Classic activity selection.' },
    ],
    optional: [
      { id: 'gr-2-d', title: 'IPO', difficulty: 'Hard', platform: 'LeetCode', number: 502, slug: 'ipo', link: 'https://leetcode.com/problems/ipo/' },
    ],
  },

  /* ─── Backtracking ─── */
  {
    id: 'backtrack-1', name: 'Backtracking', level: 'Foundation',
    slugs: ['backtracking'],
    nextId: 'backtrack-2',
    theory: {
      title: 'Systematic Search With Pruning',
      body: `Backtracking is DFS on a **decision tree**. At each step, try a choice, recurse, then **undo** the choice.

**Template:** solve(state) → for choice in choices: make(choice); if valid: solve(state+choice); undo(choice).

**Pruning:** Cut branches early using constraints. E.g., "remaining sum is negative" in subset sum.

The three classic backtracking types:
- **Permutations:** Order matters, no reuse.
- **Combinations/Subsets:** Order doesn't matter.
- **Constraint satisfaction:** Sudoku, N-Queens.`,
      keyIdeas: ['Always undo after recursion', 'Prune early to cut time', 'Use start index to avoid duplicates in combos', 'Swap-based permutations for in-place'],
    },
    compulsory: [
      { id: 'bt-1-a', title: 'Combination Sum', difficulty: 'Medium', platform: 'LeetCode', number: 39, slug: 'combination-sum', link: 'https://leetcode.com/problems/combination-sum/', hint: 'DFS with start index. Can reuse same element. Stop when sum > target.', explanation: 'backtrack(start, remaining). For each i>=start: add, recurse(i, rem-c[i]), remove.' },
      { id: 'bt-1-b', title: 'Permutations', difficulty: 'Medium', platform: 'LeetCode', number: 46, slug: 'permutations', link: 'https://leetcode.com/problems/permutations/', hint: 'Swap current element with each element from current position to end. Recurse. Swap back.', explanation: 'swap(i,j); backtrack(i+1); swap(i,j). O(n*n!) time.' },
      { id: 'bt-1-c', title: 'Subsets', difficulty: 'Medium', platform: 'LeetCode', number: 78, slug: 'subsets', link: 'https://leetcode.com/problems/subsets/', hint: 'For each element: either include or exclude. DFS with start index.', explanation: 'At each call, add current subset to result. Increment start to avoid reuse.' },
    ],
    optional: [
      { id: 'bt-1-d', title: 'N-Queens', difficulty: 'Hard', platform: 'LeetCode', number: 51, slug: 'n-queens', link: 'https://leetcode.com/problems/n-queens/' },
      { id: 'bt-1-e', title: 'Word Search', difficulty: 'Medium', platform: 'LeetCode', number: 79, slug: 'word-search', link: 'https://leetcode.com/problems/word-search/' },
    ],
  },
  {
    id: 'backtrack-2', name: 'Advanced Backtracking & Pruning', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Hard Constraints & Symmetry Breaking',
      body: `Advanced backtracking requires sophisticated **pruning strategies** and **symmetry breaking**.

**Symmetry breaking:** Avoid exploring equivalent states twice. Sort input, skip duplicate elements at the same recursion level.

**Forward checking:** Before recursing, check if constraints can still be satisfied (Sudoku: pre-check valid placements).

**Dancing Links (Algorithm X):** Knuth's algorithm for exact cover problems — conceptually: backtracking on a sparse matrix.`,
      keyIdeas: ['Sort + skip same-level duplicates', 'Constraint propagation before recursing', 'Break symmetry to cut search space', 'Iterative deepening for depth-limited search'],
    },
    compulsory: [
      { id: 'bt-2-a', title: 'Combination Sum II', difficulty: 'Medium', platform: 'LeetCode', number: 40, slug: 'combination-sum-ii', link: 'https://leetcode.com/problems/combination-sum-ii/', hint: 'Sort input. Skip same element at same recursion level to avoid duplicates.', explanation: 'if(i>start && c[i]==c[i-1]) continue. This prunes duplicate branches.' },
      { id: 'bt-2-b', title: 'Sudoku Solver', difficulty: 'Hard', platform: 'LeetCode', number: 37, slug: 'sudoku-solver', link: 'https://leetcode.com/problems/sudoku-solver/', hint: 'For each empty cell try 1-9. Check row/col/box validity. Recurse. Backtrack if stuck.', explanation: 'Forward checking: validate before placing. Bit sets for O(1) valid digit check.' },
      { id: 'bt-2-c', title: 'Palindrome Partitioning', difficulty: 'Medium', platform: 'LeetCode', number: 131, slug: 'palindrome-partitioning', link: 'https://leetcode.com/problems/palindrome-partitioning/', hint: 'Backtrack: if s[start..i] is a palindrome, add to path and recurse from i+1.', explanation: 'Pre-compute isPalin[i][j] with DP for O(1) palindrome check per call.' },
    ],
    optional: [
      { id: 'bt-2-d', title: 'Expression Add Operators', difficulty: 'Hard', platform: 'LeetCode', number: 282, slug: 'expression-add-operators', link: 'https://leetcode.com/problems/expression-add-operators/' },
    ],
  },

  /* ─── Stack & Monotonic Stack ─── */
  {
    id: 'stack-1', name: 'Stack & Monotonic Stack', level: 'Foundation',
    slugs: ['stack', 'monotonic-stack'],
    nextId: 'stack-2',
    theory: {
      title: 'Stack — Last In, First Out Power',
      body: `The stack is essential for **expression evaluation**, **balanced brackets**, **function call simulation**, and the elegant **monotonic stack** pattern.

**Monotonic Stack:** Maintain a stack in increasing or decreasing order. Each element is pushed/popped at most once → O(n) total. Classic use: Next Greater Element, Largest Rectangle in Histogram.

**Pattern:** For "next greater element" — maintain a decreasing stack. When a larger element arrives, it's the answer for everything it pops.`,
      keyIdeas: ['Monotonic stack → O(n) "next greater"', 'Each element pushes and pops at most once', 'Decreasing stack for next-greater', 'Increasing stack for next-smaller'],
    },
    compulsory: [
      { id: 'st-1-a', title: 'Valid Parentheses', difficulty: 'Easy', platform: 'LeetCode', number: 20, slug: 'valid-parentheses', link: 'https://leetcode.com/problems/valid-parentheses/', hint: 'Push open brackets. On close bracket check top. Mismatch = invalid.', explanation: 'Stack + map of matching pairs. O(n) time, O(n) space.' },
      { id: 'st-1-b', title: 'Daily Temperatures', difficulty: 'Medium', platform: 'LeetCode', number: 739, slug: 'daily-temperatures', link: 'https://leetcode.com/problems/daily-temperatures/', hint: 'Monotonic decreasing stack of indices. When warmer temp found, pop and record distance.', explanation: 'While stack and T[i]>T[stack.top]: pop, ans[popped]=i-popped. Push i.' },
      { id: 'st-1-c', title: 'Largest Rectangle in Histogram', difficulty: 'Hard', platform: 'LeetCode', number: 84, slug: 'largest-rectangle-in-histogram', link: 'https://leetcode.com/problems/largest-rectangle-in-histogram/', hint: 'Monotonic increasing stack. When bar drops, pop and compute rectangle using index gap.', explanation: 'Append 0 at end to flush stack. width = i - stack.top - 1. O(n).' },
    ],
    optional: [
      { id: 'st-1-d', title: 'Min Stack', difficulty: 'Medium', platform: 'LeetCode', number: 155, slug: 'min-stack', link: 'https://leetcode.com/problems/min-stack/' },
      { id: 'st-1-e', title: 'Trapping Rain Water', difficulty: 'Hard', platform: 'LeetCode', number: 42, slug: 'trapping-rain-water', link: 'https://leetcode.com/problems/trapping-rain-water/' },
    ],
  },
  {
    id: 'stack-2', name: 'Advanced Stack — Monotonic & Calculator', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Nested Structures & Expression Evaluation',
      body: `Advanced stack problems involve **nested structures** (decode string, basic calculator) and the **asterick monotonic stack** for 2D problems.

**Expression evaluation:** Two-stack approach (operands + operators) with precedence rules. Or build an AST.

**Maximal Rectangle:** Reduce to "largest rectangle in histogram" row by row. The histogram approach elegantly handles 2D.

**Sum of Subarray Minimums:** Each element contributes to subarrays where it is the minimum. Count using monotonic stack in O(n).`,
      keyIdeas: ['Two stacks for expression evaluation', 'Maximal rectangle = histogram per row', 'Contribution technique with monotonic stack', 'Decode string: stack of (count, built-string) pairs'],
    },
    compulsory: [
      { id: 'st-2-a', title: 'Decode String', difficulty: 'Medium', platform: 'LeetCode', number: 394, slug: 'decode-string', link: 'https://leetcode.com/problems/decode-string/', hint: 'Stack of (count, string_so_far). On ] pop and repeat current string count times.', explanation: 'Push (repeat_count, current_str) on [. On ] pop and multiply.' },
      { id: 'st-2-b', title: 'Maximal Rectangle', difficulty: 'Hard', platform: 'LeetCode', number: 85, slug: 'maximal-rectangle', link: 'https://leetcode.com/problems/maximal-rectangle/', hint: 'Build histogram row by row. Run largest-rectangle-in-histogram on each row.', explanation: 'heights[j] = heights[j]+1 if matrix[i][j]==\'1\' else 0. O(m*n).' },
      { id: 'st-2-c', title: 'Basic Calculator II', difficulty: 'Medium', platform: 'LeetCode', number: 227, slug: 'basic-calculator-ii', link: 'https://leetcode.com/problems/basic-calculator-ii/', hint: 'Process numbers and operators. Push to stack on + or -. Multiply/divide immediately.', explanation: 'On +/-: push ±num. On */: pop, multiply/divide, push result. Sum stack at end.' },
    ],
    optional: [
      { id: 'st-2-d', title: 'Sum of Subarray Minimums', difficulty: 'Medium', platform: 'LeetCode', number: 907, slug: 'sum-of-subarray-minimums', link: 'https://leetcode.com/problems/sum-of-subarray-minimums/' },
    ],
  },

  /* ─── Hash Table ─── */
  {
    id: 'hash-1', name: 'Hash Tables & Frequency Maps', level: 'Foundation',
    slugs: ['hash-table'],
    nextId: 'hash-2',
    theory: {
      title: 'O(1) Lookup With Hash Maps',
      body: `Hash tables provide O(1) average for insert, delete, and lookup. They are the go-to tool for **counting**, **deduplication**, and **fast complement lookup**.

**Frequency map:** count occurrences. Map character/number → count. Fundamental for anagram, top-k, and majority problems.

**Two Sum pattern:** For each element, check if its complement is already in the map. Store index or count.

**Rolling hash:** Used in Rabin-Karp string matching — compute hash incrementally in O(1).`,
      keyIdeas: ['Complement lookup: O(n) instead of O(n²)', 'Frequency map for counting problems', 'Set for O(1) existence checks', 'Handle collisions with chaining or probing'],
    },
    compulsory: [
      { id: 'ht-1-a', title: 'Two Sum', difficulty: 'Easy', platform: 'LeetCode', number: 1, slug: 'two-sum', link: 'https://leetcode.com/problems/two-sum/', hint: 'For each number, check if target-num is in the map. Store index.', explanation: 'map[num]=i. Check map[target-num] before adding. O(n).' },
      { id: 'ht-1-b', title: 'Group Anagrams', difficulty: 'Medium', platform: 'LeetCode', number: 49, slug: 'group-anagrams', link: 'https://leetcode.com/problems/group-anagrams/', hint: 'Sort each string as key. Group same-key strings together.', explanation: 'map[sorted(s)].append(s). O(n*k*log k) where k=max string length.' },
      { id: 'ht-1-c', title: 'Top K Frequent Elements', difficulty: 'Medium', platform: 'LeetCode', number: 347, slug: 'top-k-frequent-elements', link: 'https://leetcode.com/problems/top-k-frequent-elements/', hint: 'Bucket sort by frequency. Frequencies are bounded by n.', explanation: 'Bucket[freq] = [elements]. Scan from n down to 0. O(n).' },
    ],
    optional: [
      { id: 'ht-1-d', title: 'Longest Consecutive Sequence', difficulty: 'Medium', platform: 'LeetCode', number: 128, slug: 'longest-consecutive-sequence', link: 'https://leetcode.com/problems/longest-consecutive-sequence/' },
      { id: 'ht-1-e', title: 'Valid Anagram', difficulty: 'Easy', platform: 'LeetCode', number: 242, slug: 'valid-anagram', link: 'https://leetcode.com/problems/valid-anagram/' },
    ],
  },
  {
    id: 'hash-2', name: 'Advanced Hashing & Design', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'LRU Cache, Random Sets & Consistent Hashing',
      body: `Advanced hash problems involve **design** — building data structures from scratch.

**LRU Cache:** Combine a HashMap (O(1) lookup) with a Doubly Linked List (O(1) move-to-front). The classic system-design-in-code interview problem.

**RandomizedSet:** Insert, Delete, GetRandom all O(1). Use HashMap for index + ArrayList for values. On delete: swap with last element.

**Consistent Hashing:** Distribution of keys across nodes. Virtual nodes for balance. Minimal key movement on node addition/removal.`,
      keyIdeas: ['LRU = HashMap + Doubly Linked List', 'RandomizedSet: array + map for O(1) random', 'Delete in O(1): swap with last, update map', 'Design: always start with what ops need O(1)'],
    },
    compulsory: [
      { id: 'ht-2-a', title: 'LRU Cache', difficulty: 'Medium', platform: 'LeetCode', number: 146, slug: 'lru-cache', link: 'https://leetcode.com/problems/lru-cache/', hint: 'HashMap<key, ListNode> + doubly linked list. move-to-front on get/put.', explanation: 'Sentinel head/tail. put: if exists move-to-front; else add front (evict tail if full).' },
      { id: 'ht-2-b', title: 'Insert Delete GetRandom O(1)', difficulty: 'Medium', platform: 'LeetCode', number: 380, slug: 'insert-delete-getrandom-o1', link: 'https://leetcode.com/problems/insert-delete-getrandom-o1/', hint: 'ArrayList of values + HashMap of val→index. Delete: swap with last, update map.', explanation: 'getRandom: list[rand(0, size-1)]. All ops O(1) amortized.' },
      { id: 'ht-2-c', title: 'Time Based Key-Value Store', difficulty: 'Medium', platform: 'LeetCode', number: 981, slug: 'time-based-key-value-store', link: 'https://leetcode.com/problems/time-based-key-value-store/', hint: 'Map<key, list of (timestamp, value)>. Binary search on timestamps for get.', explanation: 'Timestamps are always increasing → binary search for largest ≤ timestamp.' },
    ],
    optional: [
      { id: 'ht-2-d', title: 'All O`one Data Structure', difficulty: 'Hard', platform: 'LeetCode', number: 432, slug: 'all-oone-data-structure', link: 'https://leetcode.com/problems/all-oone-data-structure/' },
    ],
  },

  /* ─── Sorting & Divide/Conquer ─── */
  {
    id: 'sort-1', name: 'Sorting & Divide and Conquer', level: 'Foundation',
    slugs: ['sorting', 'divide-and-conquer', 'merge-sort'],
    nextId: 'sort-2',
    theory: {
      title: 'Sorting Algorithms & Divide & Conquer',
      body: `Sorting is the foundation of many algorithms. Mastering **merge sort** and **quick sort** conceptually is critical.

**Merge Sort:** O(n log n) always. Divide → sort halves → merge. Classic divide and conquer. Stable.

**Quick Sort:** O(n log n) average. Partition around pivot. In-place. Choose random pivot to avoid O(n²) worst case.

**Counting Sort / Radix Sort:** O(n+k) for bounded key ranges. Use when comparison-based O(n log n) is a bottleneck.`,
      keyIdeas: ['Merge sort = reliable O(n log n)', 'Quick sort = fast in practice', 'Count inversions via merge sort', 'Stable vs unstable sorting'],
    },
    compulsory: [
      { id: 'so-1-a', title: 'Sort an Array', difficulty: 'Medium', platform: 'LeetCode', number: 912, slug: 'sort-an-array', link: 'https://leetcode.com/problems/sort-an-array/', hint: 'Implement merge sort or heap sort. No built-ins.', explanation: 'Merge sort: divide at mid, sort halves, merge. O(n log n) guaranteed.' },
      { id: 'so-1-b', title: 'Merge Sorted Array', difficulty: 'Easy', platform: 'LeetCode', number: 88, slug: 'merge-sorted-array', link: 'https://leetcode.com/problems/merge-sorted-array/', hint: 'Fill from the back. Two pointers starting at ends of each array.', explanation: 'p1=m-1, p2=n-1, p=m+n-1. Place larger element at p moving backward. O(m+n).' },
      { id: 'so-1-c', title: 'Count of Smaller Numbers After Self', difficulty: 'Hard', platform: 'LeetCode', number: 315, slug: 'count-of-smaller-numbers-after-self', link: 'https://leetcode.com/problems/count-of-smaller-numbers-after-self/', hint: 'Count inversions using modified merge sort. When merging, count how many right-half elements crossed.', explanation: 'During merge: count right elements placed before left element as inversions.' },
    ],
    optional: [
      { id: 'so-1-d', title: 'Kth Largest Element in an Array', difficulty: 'Medium', platform: 'LeetCode', number: 215, slug: 'kth-largest-element-in-an-array', link: 'https://leetcode.com/problems/kth-largest-element-in-an-array/' },
    ],
  },
  {
    id: 'sort-2', name: 'Advanced Sorting — Custom & QuickSelect', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'QuickSelect, Custom Comparators & External Sort',
      body: `**QuickSelect:** Find the kth smallest in O(n) average (O(n²) worst). Partition like QuickSort but only recurse into one side.

**Custom comparators:** Java's Comparator, Python's functools.cmp_to_key, or C++'s lambda comparators let you sort by arbitrary criteria.

**Patience Sorting:** Used to find LIS in O(n log n). Place cards on "piles" greedily — number of piles = LIS length.

**Comparison lower bound:** Any comparison-based sort is Ω(n log n). Beating this requires structure (counting, radix).`,
      keyIdeas: ['QuickSelect: O(n) average kth element', 'Custom sort by (key1, key2) for multi-criteria', 'Patience sort for LIS in O(n log n)', 'External sort for data larger than RAM'],
    },
    compulsory: [
      { id: 'so-2-a', title: 'Wiggle Sort II', difficulty: 'Medium', platform: 'LeetCode', number: 324, slug: 'wiggle-sort-ii', link: 'https://leetcode.com/problems/wiggle-sort-ii/', hint: 'Find median with QuickSelect. 3-way partition (Dutch flag). Place with virtual indexing.', explanation: 'Complex O(n) solution using QuickSelect + 3-way partition + index mapping.' },
      { id: 'so-2-b', title: 'Largest Number', difficulty: 'Medium', platform: 'LeetCode', number: 179, slug: 'largest-number', link: 'https://leetcode.com/problems/largest-number/', hint: 'Custom comparator: compare ab vs ba as strings. Sort descending.', explanation: 'sort key: compare str(a)+str(b) vs str(b)+str(a). Watch for "0000" edge case.' },
      { id: 'so-2-c', title: 'H-Index', difficulty: 'Medium', platform: 'LeetCode', number: 274, slug: 'h-index', link: 'https://leetcode.com/problems/h-index/', hint: 'Sort descending. Find largest h where citations[h-1] >= h.', explanation: 'Or counting sort O(n). Count papers with each citation count, scan from high.' },
    ],
    optional: [
      { id: 'so-2-d', title: 'Find the Duplicate Number', difficulty: 'Medium', platform: 'LeetCode', number: 287, slug: 'find-the-duplicate-number', link: 'https://leetcode.com/problems/find-the-duplicate-number/' },
    ],
  },

  /* ─── Linked List ─── */
  {
    id: 'll-1', name: 'Linked Lists', level: 'Foundation',
    slugs: ['linked-list'],
    nextId: 'll-2',
    theory: {
      title: 'Pointers, Cycles & Two-Pointer Tricks',
      body: `Linked lists shine with **pointer manipulation**. Most problems reduce to: traverse, modify links, or detect patterns.

**Floyd's Cycle Detection:** Slow pointer moves 1 step, fast moves 2. If they meet, there's a cycle. To find the start: move slow to head, advance both 1 step until they meet again.

**Reverse a Linked List:** prev=null, cur=head. While cur: next=cur.next; cur.next=prev; prev=cur; cur=next. Return prev.

**Dummy node trick:** Create a dummy node before head to simplify edge cases at the head.`,
      keyIdeas: ['Floyd\'s: slow+fast pointers for cycle', 'Reverse: prev/cur/next pointers', 'Dummy head for uniform edge handling', 'Find middle: slow moves half as fast'],
    },
    compulsory: [
      { id: 'll-1-a', title: 'Reverse Linked List', difficulty: 'Easy', platform: 'LeetCode', number: 206, slug: 'reverse-linked-list', link: 'https://leetcode.com/problems/reverse-linked-list/', hint: 'Iterative: prev=null. For each node: save next, point back, advance. O(n) O(1).', explanation: 'prev=null;cur=head;while cur: next=cur.next;cur.next=prev;prev=cur;cur=next. return prev.' },
      { id: 'll-1-b', title: 'Linked List Cycle', difficulty: 'Easy', platform: 'LeetCode', number: 141, slug: 'linked-list-cycle', link: 'https://leetcode.com/problems/linked-list-cycle/', hint: 'Floyd\'s cycle detection. Fast=2 steps, slow=1. If they meet, cycle exists.', explanation: 'If fast==null or fast.next==null: no cycle. Return fast==slow after loop.' },
      { id: 'll-1-c', title: 'Merge Two Sorted Lists', difficulty: 'Easy', platform: 'LeetCode', number: 21, slug: 'merge-two-sorted-lists', link: 'https://leetcode.com/problems/merge-two-sorted-lists/', hint: 'Dummy head. Compare l1 and l2. Attach smaller, advance that pointer.', explanation: 'Iterative with dummy node. Attach remaining list at end. O(m+n).' },
    ],
    optional: [
      { id: 'll-1-d', title: 'Remove Nth Node From End', difficulty: 'Medium', platform: 'LeetCode', number: 19, slug: 'remove-nth-node-from-end-of-list', link: 'https://leetcode.com/problems/remove-nth-node-from-end-of-list/' },
      { id: 'll-1-e', title: 'Reorder List', difficulty: 'Medium', platform: 'LeetCode', number: 143, slug: 'reorder-list', link: 'https://leetcode.com/problems/reorder-list/' },
    ],
  },
  {
    id: 'll-2', name: 'Advanced Linked Lists — Hard Ops', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Complex List Operations & In-Place Tricks',
      body: `Advanced linked list problems require complex in-place transformations with O(1) space.

**Reverse in groups:** Reverse every k nodes. Identify group, reverse it, connect to previous tail, move to next group.

**Skip+Delete:** For "copy list with random pointer" — interleave original and copy nodes in one pass, set random pointers, split.

**Add Numbers:** Reverse both lists, add digit by digit, handle carry, reverse result.`,
      keyIdeas: ['In-place group reversal with 4 pointers', 'Interleave trick for random pointer copy', 'Handle carry propagation in number addition', 'Flatten multilevel list with recursion or stack'],
    },
    compulsory: [
      { id: 'll-2-a', title: 'Copy List with Random Pointer', difficulty: 'Medium', platform: 'LeetCode', number: 138, slug: 'copy-list-with-random-pointer', link: 'https://leetcode.com/problems/copy-list-with-random-pointer/', hint: 'Interleave: original→copy→original→copy. Set copy.random. Split.', explanation: 'Three passes: interleave, set random pointers, split. O(n) O(1) extra.' },
      { id: 'll-2-b', title: 'Reverse Nodes in k-Group', difficulty: 'Hard', platform: 'LeetCode', number: 25, slug: 'reverse-nodes-in-k-group', link: 'https://leetcode.com/problems/reverse-nodes-in-k-group/', hint: 'Check k nodes exist. Reverse them. Connect prevTail to new head. Recurse for rest.', explanation: 'prevTail.next = reverse(cur, k); new head = recursion result of next group.' },
      { id: 'll-2-c', title: 'LFU Cache', difficulty: 'Hard', platform: 'LeetCode', number: 460, slug: 'lfu-cache', link: 'https://leetcode.com/problems/lfu-cache/', hint: 'HashMap of key→value+freq. HashMap of freq→DLL. Track minFreq.', explanation: 'On access: remove from freq-list, add to (freq+1)-list, update minFreq.' },
    ],
    optional: [
      { id: 'll-2-d', title: 'Sort List', difficulty: 'Medium', platform: 'LeetCode', number: 148, slug: 'sort-list', link: 'https://leetcode.com/problems/sort-list/' },
    ],
  },

  /* ─── Math / Number Theory ─── */
  {
    id: 'math-1', name: 'Math & Number Theory', level: 'Foundation',
    slugs: ['math', 'number-theory'],
    nextId: 'math-2',
    theory: {
      title: 'Primes, GCD & Modular Arithmetic',
      body: `Math problems in DSA cover **number theory**, **combinatorics**, and **geometry basics**.

**GCD & LCM:** Euclidean algorithm: gcd(a,b) = gcd(b, a%b). gcd(a,0)=a. LCM = a*b/gcd(a,b).

**Sieve of Eratosthenes:** Find all primes up to n in O(n log log n).

**Modular Arithmetic:** (a+b)%m = ((a%m)+(b%m))%m. For division: use Fermat's little theorem when m is prime: a^(m-2) mod m.`,
      keyIdeas: ['Euclidean GCD: O(log min(a,b))', 'Sieve of Eratosthenes for primes', '(a*b)%m to prevent overflow', 'Fermat\'s little theorem for modular inverse'],
    },
    compulsory: [
      { id: 'ma-1-a', title: 'Count Primes', difficulty: 'Medium', platform: 'LeetCode', number: 204, slug: 'count-primes', link: 'https://leetcode.com/problems/count-primes/', hint: 'Sieve of Eratosthenes. Mark multiples as composite. O(n log log n).', explanation: 'sieve[i]=true initially. For i≥2 if sieve[i]: mark j=i*i, i*i+i, ... as false.' },
      { id: 'ma-1-b', title: 'Power of Three', difficulty: 'Easy', platform: 'LeetCode', number: 326, slug: 'power-of-three', link: 'https://leetcode.com/problems/power-of-three/', hint: 'Loop: divide by 3. Remainder must always be 0. At end, n must equal 1.', explanation: 'Or: the largest int power of 3 is 1162261467. Check if it\'s divisible by n.' },
      { id: 'ma-1-c', title: 'Ugly Number II', difficulty: 'Medium', platform: 'LeetCode', number: 264, slug: 'ugly-number-ii', link: 'https://leetcode.com/problems/ugly-number-ii/', hint: 'Three pointers for factors 2, 3, 5. Each step pick the minimum next ugly.', explanation: 'dp[i]=min(dp[p2]*2, dp[p3]*3, dp[p5]*5). Advance the pointer that was used.' },
    ],
    optional: [
      { id: 'ma-1-d', title: 'Integer Break', difficulty: 'Medium', platform: 'LeetCode', number: 343, slug: 'integer-break', link: 'https://leetcode.com/problems/integer-break/' },
    ],
  },
  {
    id: 'math-2', name: 'Advanced Math — Combinatorics & Geometry', level: 'Advanced',
    slugs: [],
    nextId: null,
    theory: {
      title: 'Combinatorics, Pascal\'s Triangle & Geometry',
      body: `**Pascal\'s Triangle / Combinatorics:** C(n,k) = C(n-1,k-1)+C(n-1,k). Useful for counting paths, subsets, and probability.

**Fast Power:** a^b mod m in O(log b) using repeated squaring (binary exponentiation).

**Geometry Basics:** Cross product for direction, dot product for angle, convex hull algorithms.

**Catalan Numbers:** Count valid parenthesizations, BST shapes, monotone paths: C(n) = C(2n,n)/(n+1).`,
      keyIdeas: ['Binary exponentiation: O(log n)', 'Pascal\'s row n contains C(n,k) values', 'Cross product sign = turn direction', 'Catalan number for bracket/BST problems'],
    },
    compulsory: [
      { id: 'ma-2-a', title: 'Pow(x, n)', difficulty: 'Medium', platform: 'LeetCode', number: 50, slug: 'powx-n', link: 'https://leetcode.com/problems/powx-n/', hint: 'Fast power: if n is even, x^n = (x^(n/2))^2. Handle n<0 by x=1/x.', explanation: 'Recursive O(log n). Handle n=INT_MIN carefully (overflow on -n).' },
      { id: 'ma-2-b', title: 'Pascal\'s Triangle', difficulty: 'Easy', platform: 'LeetCode', number: 118, slug: 'pascals-triangle', link: 'https://leetcode.com/problems/pascals-triangle/', hint: 'Each element = sum of two above. First and last element of each row = 1.', explanation: 'O(n²) time and space. Build row by row.' },
      { id: 'ma-2-c', title: 'Super Pow', difficulty: 'Medium', platform: 'LeetCode', number: 372, slug: 'super-pow', link: 'https://leetcode.com/problems/super-pow/', hint: 'a^[d1,d2,...,dk] = (a^[d1,...,dk-1])^10 * a^dk. Modular at each step.', explanation: 'Recursive with modular exponentiation. Use 1337 as modulus.' },
    ],
    optional: [
      { id: 'ma-2-d', title: 'Max Points on a Line', difficulty: 'Hard', platform: 'LeetCode', number: 149, slug: 'max-points-on-a-line', link: 'https://leetcode.com/problems/max-points-on-a-line/' },
    ],
  },
];

/* Map: topic slug → entry-point topic id */
const SLUG_TO_ID = {
  'dynamic-programming': 'dp-1',
  'array': 'arrays-1',
  'string': 'twoptr-1',
  'tree': 'trees-1',
  'binary-tree': 'trees-1',
  'binary-search-tree': 'trees-2',
  'graph': 'graphs-1',
  'depth-first-search': 'graphs-1',
  'breadth-first-search': 'graphs-1',
  'shortest-path': 'graphs-2',
  'binary-search': 'bsearch-1',
  'hash-table': 'hash-1',
  'two-pointers': 'twoptr-1',
  'sliding-window': 'twoptr-1',
  'greedy': 'greedy-1',
  'backtracking': 'backtrack-1',
  'stack': 'stack-1',
  'monotonic-stack': 'stack-1',
  'sorting': 'sort-1',
  'merge-sort': 'sort-1',
  'divide-and-conquer': 'sort-1',
  'bit-manipulation': 'bits-1',
  'linked-list': 'll-1',
  'math': 'math-1',
  'number-theory': 'math-1',
  'recursion': 'backtrack-1',
  'trie': 'trees-2',
  'segment-tree': 'trees-2',
};

/* Map: topic slug → Master II advanced topic id (Higher difficulty & Hard LeetCode questions) */
const SLUG_TO_MASTER_II = {
  'array': 'arrays-2',
  'arrays': 'arrays-2',
  'arrays-1': 'arrays-2',
  'dynamic-programming': 'dp-2',
  'dp': 'dp-2',
  'dp-1': 'dp-2',
  'graph': 'graphs-2',
  'graphs': 'graphs-2',
  'graphs-1': 'graphs-2',
  'tree': 'trees-2',
  'trees': 'trees-2',
  'trees-1': 'trees-2',
  'binary-tree': 'trees-2',
  'binary-search-tree': 'trees-2',
  'binary-search': 'bsearch-2',
  'bsearch-1': 'bsearch-2',
  'two-pointers': 'twoptr-2',
  'twoptr-1': 'twoptr-2',
  'sliding-window': 'twoptr-2',
  'string': 'twoptr-2',
  'strings': 'twoptr-2',
  'stack': 'stack-2',
  'stack-1': 'stack-2',
  'monotonic-stack': 'stack-2',
  'hash-table': 'hash-2',
  'hash-1': 'hash-2',
  'hash': 'hash-2',
  'linked-list': 'll-2',
  'll-1': 'll-2',
  'sorting': 'sort-2',
  'sort-1': 'sort-2',
  'greedy': 'greedy-2',
  'greedy-1': 'greedy-2',
  'backtracking': 'backtrack-2',
  'backtrack-1': 'backtrack-2',
  'bit-manipulation': 'bits-2',
  'bits-1': 'bits-2',
  'math': 'math-2',
  'math-1': 'math-2',
  'number-theory': 'math-2',
  'trie': 'trees-2',
  'shortest-path': 'graphs-2',
  'segment-tree': 'trees-2',
};

/* Default queue if backend has no weak areas (Arrays first) */
const DEFAULT_QUEUE = ['arrays-1', 'dp-1', 'graphs-1', 'bsearch-1', 'twoptr-1', 'hash-1', 'trees-1', 'backtrack-1', 'bits-1', 'greedy-1', 'stack-1', 'sort-1', 'll-1'];

const COMBINED_ALL_TOPICS = [...ALL_TOPICS];

const TOPIC_MAP = Object.fromEntries(COMBINED_ALL_TOPICS.map(t => [t.id, t]));

function loadCurriculumCatalog() {
  if (_catalogLoaded) return Promise.resolve();
  if (_catalogPromise) return _catalogPromise;
  _catalogPromise = import('./curriculumCatalogData.js').then((mod) => {
    const existingIds = new Set(COMBINED_ALL_TOPICS.map((t) => t.id));
    for (const item of (mod.ALL_CURRICULUM_CATALOG || [])) {
      if (!existingIds.has(item.id)) {
        COMBINED_ALL_TOPICS.push(item);
        TOPIC_MAP[item.id] = item;
        existingIds.add(item.id);
      }
    }
    if (Array.isArray(mod.CURRICULUM_CATEGORIES)) {
      CURRICULUM_CATEGORIES = mod.CURRICULUM_CATEGORIES;
    }
    _catalogLoaded = true;
  });
  return _catalogPromise;
}
const DIFF_COLOR = { Easy: '#6BBF97', Medium: '#D4A85E', Hard: '#D97777' };
const DIFF_COLOR_LIGHT = { Easy: '#2F855A', Medium: '#A16207', Hard: '#B83232' };

/* ── Canonical Pedagogical Order & Prerequisite Validation ── */
const CANONICAL_ORDER = [
  'arrays-1', 'twoptr-1', 'stack-1', 'hash-1', 'bsearch-1', 'sort-1', 'll-1',
  'trees-1', 'backtrack-1', 'greedy-1', 'graphs-1', 'dp-1', 'bits-1', 'math-1',
  'arrays-2', 'twoptr-2', 'stack-2', 'hash-2', 'bsearch-2', 'sort-2', 'll-2',
  'trees-2', 'backtrack-2', 'greedy-2', 'graphs-2', 'dp-2', 'bits-2', 'math-2',
  'dp-3'
];

const PREREQUISITE_RULES = [
  { child: 'dp-1', parent: 'arrays-1', reason: 'Arrays & index manipulation are required before DP state recurrences.' },
  { child: 'dp-2', parent: 'dp-1', reason: 'Foundation DP must be mastered before tackling 2D grid and Knapsack DP.' },
  { child: 'dp-3', parent: 'dp-2', reason: '2D DP is a prerequisite for advanced State Machine and Tree DP.' },
  { child: 'graphs-1', parent: 'trees-1', reason: 'Tree traversals build the recursive intuitions needed for general graph traversal.' },
  { child: 'graphs-2', parent: 'graphs-1', reason: 'Basic BFS/DFS is required before shortest path algorithms like Dijkstra.' },
  { child: 'trees-2', parent: 'trees-1', reason: 'Binary tree foundations are required before advanced BST and Trie structures.' },
  { child: 'bsearch-2', parent: 'bsearch-1', reason: 'Standard binary search must be mastered before binary search on answer spaces.' },
  { child: 'arrays-2', parent: 'arrays-1', reason: 'Foundation array techniques are required for complex interval manipulations.' },
  { child: 'twoptr-2', parent: 'twoptr-1', reason: 'Basic two pointers is required before monotonic deque sliding window.' },
  { child: 'stack-2', parent: 'stack-1', reason: 'Basic stack matching is required before expression evaluation calculators.' },
  { child: 'hash-2', parent: 'hash-1', reason: 'Hash table foundations must be solidified before composite LRU cache design.' },
  { child: 'sort-2', parent: 'sort-1', reason: 'Basic merge/quick sort concepts are needed before QuickSelect and custom comparators.' },
  { child: 'll-2', parent: 'll-1', reason: 'Pointer updates in simple lists are required before hard linked list operations.' },
  { child: 'bits-2', parent: 'bits-1', reason: 'Bitwise primitives are required before complex bitmask DP states.' },
  { child: 'greedy-2', parent: 'greedy-1', reason: 'Basic greedy choices are required before interval and heap-based greedy patterns.' },
  { child: 'backtrack-2', parent: 'backtrack-1', reason: 'Standard recursive backtracking is required before advanced branch pruning.' },
  { child: 'math-2', parent: 'math-1', reason: 'Number theory basics are required before advanced combinatorics and geometry.' },
];

function validatePlanOrder(queue) {
  const warnings = [];
  const posMap = new Map();
  queue.forEach((id, idx) => posMap.set(id, idx));

  for (const rule of PREREQUISITE_RULES) {
    if (posMap.has(rule.child) && posMap.has(rule.parent)) {
      const childPos = posMap.get(rule.child);
      const parentPos = posMap.get(rule.parent);
      if (childPos < parentPos) {
        const childName = TOPIC_MAP[rule.child]?.name || rule.child;
        const parentName = TOPIC_MAP[rule.parent]?.name || rule.parent;
        warnings.push({
          child: rule.child,
          parent: rule.parent,
          message: `"${childName}" is scheduled before prerequisite "${parentName}".`,
          reason: rule.reason,
          recommendation: `Move "${parentName}" ahead of "${childName}".`
        });
      }
    }
  }
  return warnings;
}

function autoReformQueue(queue) {
  return [...queue].sort((a, b) => {
    const idxA = CANONICAL_ORDER.indexOf(a);
    const idxB = CANONICAL_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return 0;
  });
}

/* ── localStorage helpers ── */
export function loadProgress(userId) {
  try {
    const raw = localStorage.getItem(`algomind_plan_v2_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);

    // One-time switch to make Arrays & Prefix Sum the active starting topic (preserves all solved progress)
    const migKey = `algomind_arrays_default_v1_${userId}`;
    if (!localStorage.getItem(migKey) && parsed && Array.isArray(parsed.queue)) {
      const rest = parsed.queue.filter((id) => id !== 'arrays-1');
      const next = {
        ...parsed,
        queue: ['arrays-1', ...rest],
        currentIdx: 0,
      };
      localStorage.setItem(migKey, 'true');
      localStorage.setItem(`algomind_plan_v2_${userId}`, JSON.stringify(next));
      return next;
    }

    return parsed;
  } catch { return null; }
}
/* ── Write a tiny same-topic snapshot so Dashboard renders in 0ms without importing this 615KB chunk ── */
function buildTopicPool(topic, doneSet, verifiedSet) {
  if (!topic) return [];
  const toRow = (p, isOptional = false) => ({
    id: p.id,
    topicId: topic.id,
    topicSlugs: topic.slugs || [],
    title: p.title,
    difficulty: (p.difficulty || 'Medium').toLowerCase(),
    category: topic.name,
    slug: p.slug || '',
    href: p.link || `https://leetcode.com/problems/${p.slug}/`,
    platform: (p.platform || 'LeetCode').toLowerCase(),
    isOptional,
    isDone: doneSet.has(p.id) || verifiedSet.has(p.id),
    isVerified: verifiedSet.has(p.id),
  });
  const seen = new Set();
  const out = [];
  for (const p of topic.compulsory || []) {
    if (!p || !p.title || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(toRow(p, false));
  }
  for (const p of topic.optional || []) {
    if (!p || !p.title || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(toRow(p, true));
  }
  return out;
}

function selectSameTopicRows(topicPool, limit = 3) {
  if (topicPool.length === 0) return [];
  const compulsory = topicPool.filter((r) => !r.isOptional);
  const optional = topicPool.filter((r) => r.isOptional);
  const compulsoryUnsolved = compulsory.filter((r) => !r.isDone);

  // Stay on the active plan's compulsory rows until ALL of them are solved
  // (keeping solved rows below so flip -> slide-down plays inside the 3-row table).
  if (compulsoryUnsolved.length > 0) {
    const ordered = [...compulsoryUnsolved, ...compulsory.filter((r) => r.isDone)];
    if (ordered.length < limit) {
      ordered.push(...optional.filter((r) => !r.isDone), ...optional.filter((r) => r.isDone));
    }
    return ordered.slice(0, limit);
  }

  // All compulsory rows for this plan are done — pull MORE questions from the SAME topic
  // (never auto-jump to the next plan; user moves to next plan manually).
  const optionalUnsolved = optional.filter((r) => !r.isDone);
  if (optionalUnsolved.length > 0) {
    const filled = [...optionalUnsolved, ...optional.filter((r) => r.isDone)];
    if (filled.length < limit) {
      filled.push(...compulsory);
    }
    return filled.slice(0, limit);
  }

  // If every compulsory + optional row is solved, keep showing the same topic.
  return [...optional, ...compulsory].slice(0, limit);
}

function writeDashboardSnapshot(userId, data) {
  try {
    const queue = Array.isArray(data?.queue) && data.queue.length > 0 ? data.queue : DEFAULT_QUEUE;
    const startIdx = Math.min(Math.max(0, data?.currentIdx ?? 0), Math.max(0, queue.length - 1));
    const doneSet = new Set(data?.done ?? []);
    const verifiedSet = new Set(data?.verified ?? []);
    const activeTopicId = queue[startIdx] || DEFAULT_QUEUE[0];
    const activeTopic = TOPIC_MAP[activeTopicId] ?? TOPIC_MAP[DEFAULT_QUEUE[0]];
    const pool = buildTopicPool(activeTopic, doneSet, verifiedSet);
    const rows = selectSameTopicRows(pool, 3);

    localStorage.setItem(`algomind_dashboard_plan_cache_${userId}`, JSON.stringify(rows));
    localStorage.setItem(`algomind_dashboard_topic_pool_${userId}`, JSON.stringify({
      topicId: activeTopic?.id || activeTopicId,
      topicName: activeTopic?.name || '',
      topicSlugs: activeTopic?.slugs || [],
      rows: pool,
    }));
    return rows;
  } catch {
    return [];
  }
}

export function saveProgress(userId, data) {
  try {
    localStorage.setItem(`algomind_plan_v2_${userId}`, JSON.stringify(data));
    const snapshot = writeDashboardSnapshot(userId, data);
    window.dispatchEvent(new CustomEvent('algomind:plan-updated', { detail: { userId, data, snapshot } }));
  } catch { }
}

/* ── Build initial topic queue from weak areas ── */
export function buildQueue(weakAreas = []) {
  const seen = new Set();
  const queue = [];

  // Add topics from backend weak areas (sorted weakest first)
  for (const w of weakAreas) {
    const id = SLUG_TO_ID[w.topic_slug] ?? SLUG_TO_ID[w.topic_name?.toLowerCase().replace(/\s+/g, '-')];
    if (id && !seen.has(id)) { seen.add(id); queue.push(id); }
  }

  // Fill with defaults if not enough
  for (const id of DEFAULT_QUEUE) {
    if (!seen.has(id)) { seen.add(id); queue.push(id); }
  }

  return queue;
}

/* ── Read the real next 3 active Practice/Plan questions persistently ── */
export function getDashboardPlanQuestions(userId, weakAreas = [], limit = 3) {
  const saved = loadProgress(userId);
  const migKey = `algomind_arrays_default_v1_${userId}`;
  const rawQueue = (saved?.queue && saved.queue.length > 0)
    ? saved.queue
    : (weakAreas.length > 0 ? buildQueue(weakAreas) : DEFAULT_QUEUE);

  const queue = !saved
    ? ['arrays-1', ...rawQueue.filter((id) => id !== 'arrays-1')]
    : rawQueue;

  // Persist initial queue once (with Arrays active) so Dashboard and PlanView share the exact same state
  if (!saved) {
    try { localStorage.setItem(migKey, 'true'); } catch { }
    saveProgress(userId, { queue, currentIdx: 0, completed: [], done: [], verified: [] });
  }

  const startIdx = Math.min(Math.max(0, saved?.currentIdx ?? 0), Math.max(0, queue.length - 1));
  const doneSet = new Set(saved?.done ?? []);
  const verifiedSet = new Set(saved?.verified ?? []);

  const activeTopicId = queue[startIdx] || DEFAULT_QUEUE[0];
  const activeTopic = TOPIC_MAP[activeTopicId] ?? TOPIC_MAP[DEFAULT_QUEUE[0]];
  const pool = buildTopicPool(activeTopic, doneSet, verifiedSet);
  return selectSameTopicRows(pool, limit);
}

/* ── Persist manual tick toggle directly in PlanViewPage's storage key (never resets daily) ── */
export function toggleDashboardPlanDone(userId, problemId, weakAreas = []) {
  const saved = loadProgress(userId) ?? {
    queue: weakAreas.length > 0 ? buildQueue(weakAreas) : DEFAULT_QUEUE,
    currentIdx: 0,
    completed: [],
    done: [],
    verified: [],
  };
  const doneSet = new Set(saved.done ?? []);
  const markingDone = !doneSet.has(problemId);
  if (markingDone) doneSet.add(problemId);
  else doneSet.delete(problemId);

  saveProgress(userId, {
    ...saved,
    done: [...doneSet],
  });
  return markingDone;
}

/* ── Persist auto-verified problem IDs from backend check (updates both verified & done) ── */
export function markDashboardPlanVerified(userId, problemIds = [], weakAreas = []) {
  if (!Array.isArray(problemIds) || problemIds.length === 0) return false;
  const saved = loadProgress(userId) ?? {
    queue: weakAreas.length > 0 ? buildQueue(weakAreas) : DEFAULT_QUEUE,
    currentIdx: 0,
    completed: [],
    done: [],
    verified: [],
  };
  const doneSet = new Set(saved.done ?? []);
  const verifiedSet = new Set(saved.verified ?? []);
  let changed = false;

  for (const id of problemIds) {
    if (!id) continue;
    if (!doneSet.has(id)) { doneSet.add(id); changed = true; }
    if (!verifiedSet.has(id)) { verifiedSet.add(id); changed = true; }
  }

  if (changed) {
    saveProgress(userId, {
      ...saved,
      done: [...doneSet],
      verified: [...verifiedSet],
    });
  }
  return changed;
}

/* ── Extend queue when running low (add advanced versions) ── */
function extendQueue(queue, completedSet) {
  const extra = [];
  const inQueue = new Set(queue);
  // Add nextId of every completed topic not already queued
  for (const id of completedSet) {
    const topic = TOPIC_MAP[id];
    if (topic?.nextId && !inQueue.has(topic.nextId)) {
      inQueue.add(topic.nextId);
      extra.push(topic.nextId);
    }
  }
  // If still not enough, add more default advanced topics
  if (queue.length + extra.length < 5) {
    for (const t of ALL_TOPICS) {
      if (!inQueue.has(t.id)) {
        inQueue.add(t.id);
        extra.push(t.id);
        if (queue.length + extra.length >= 10) break;
      }
    }
  }
  return extra;
}

/* ══════════════════════════════════════════════════════════════════
   ProblemRow
══════════════════════════════════════════════════════════════════ */
function ProblemRow({ problem, isDone, isVerified, isSlidingDown, isShiftingUp, onToggle, onVerify, verifying, isDark, border, textPri, textSec, onAsk }) {
  const [drawer, setDrawer] = useState(null);
  const diffColor = isDark ? (DIFF_COLOR[problem.difficulty] || textSec) : (DIFF_COLOR_LIGHT[problem.difficulty] || textSec);
  const surfLow = isDark ? '#18181B' : '#F4F4F6';
  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F8F8FA 100%)';
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const okBg = isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)';
  const okBorder = isDark ? 'rgba(95,168,133,0.32)' : 'rgba(47,133,90,0.26)';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';

  return (
    <div
      className={`rounded-2xl overflow-hidden dash-row-anim${isSlidingDown ? ' plan-row-slide-bottom' : ''}${isShiftingUp ? ' plan-row-shift-up' : ''}`}
      style={{
        background: cardBg,
        border: `1px solid ${isVerified ? okBorder : border}`,
        opacity: isDone ? 0.78 : 1,
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-4">
        <div className="flex items-center gap-3.5 flex-grow min-w-0">
          {/* Checkbox — interactive only for optional (onToggle provided); compulsory = verify only */}
          <div
            onClick={onToggle ?? undefined}
            className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-gpu ${onToggle ? 'cursor-pointer hover:scale-105' : 'cursor-default'}`}
            style={{
              background: isVerified ? okColor : isDone ? (isDark ? '#F4F4F5' : '#18181B') : 'transparent',
              border: `1.5px solid ${isVerified ? okColor : isDone ? (isDark ? '#F4F4F5' : '#18181B') : (isDark ? 'rgba(255,255,255,0.22)' : 'rgba(9,9,11,0.22)')}`,
            }}
          >
            {(isDone || isVerified) && (
              <span className="material-symbols-outlined" style={{ fontSize: '13px', fontVariationSettings: "'FILL' 1", color: isVerified ? '#09090B' : (isDark ? '#09090B' : '#FFFFFF') }}>check</span>
            )}
          </div>

          {/* Info */}
          <div className="flex-grow min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-[13px] font-semibold truncate" style={{ color: isDone ? textSec : textPri, textDecoration: isDone && !isVerified ? 'line-through' : 'none' }}>
                {problem.number ? `#${problem.number} · ` : ''}{problem.title}
              </p>
              {isVerified && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md" style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}>
                  Verified
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs font-medium" style={{ color: diffColor }}>{problem.difficulty}</span>
              <span style={{ color: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(9,9,11,0.18)' }}>·</span>
              <span className="text-xs" style={{ color: textSec }}>{problem.platform}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          {problem.hint && (
            <button
              onClick={() => setDrawer(drawer === 'hint' ? null : 'hint')}
              className="plan-btn-flow text-xs font-medium px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap"
              style={{
                background: drawer === 'hint' ? btnBg : surfLow,
                color: drawer === 'hint' ? btnFg : textSec,
                border: `1px solid ${border}`,
              }}
            >
              Hint
            </button>
          )}
          <button
            onClick={onAsk}
            className="plan-btn-flow text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
          >
            <span>Ask Mentor</span>
          </button>
          {problem.slug && !isVerified && (
            <button
              onClick={() => onVerify(problem)}
              disabled={verifying === problem.id}
              className="plan-btn-flow text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-1 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}
            >
              {verifying === problem.id
                ? <span className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                : <span className="material-symbols-outlined" style={{ fontSize: '13px', fontVariationSettings: "'FILL' 1" }}>verified</span>}
              {verifying === problem.id ? 'Checking...' : 'Check'}
            </button>
          )}
          <a
            href={problem.link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              try {
                window.postMessage({
                  type: 'ALGOMIND_TRACK_SOLVE',
                  slug: problem.slug || '',
                  title: problem.title,
                  url: problem.link,
                  platform: (problem.platform || 'leetcode').toLowerCase(),
                  source: 'plan',
                }, '*');
              } catch { }
            }}
            className="plan-btn-flow text-xs font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1 whitespace-nowrap"
            style={{ background: btnBg, color: btnFg, border: `1px solid ${border}` }}
          >
            Solve
            <span className="material-symbols-outlined" style={{ fontSize: '12px' }}>open_in_new</span>
          </a>
        </div>
      </div>

      {/* Drawer */}
      {drawer && (
        <div className="px-5 pb-4" style={{ borderTop: `1px solid ${border}` }}>
          <div className="rounded-xl px-4 py-3 mt-3" style={{ background: surfLow, border: `1px solid ${border}` }}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] mb-1.5" style={{ color: textPri }}>
              {drawer === 'hint' ? 'Hint' : 'Explanation'}
            </p>
            <p className="text-[13px] leading-relaxed" style={{ color: textSec }}>
              {drawer === 'hint' ? problem.hint : problem.explanation}
            </p>
            {drawer === 'hint' && problem.explanation && (
              <button onClick={() => setDrawer('explain')} className="mt-2.5 text-xs font-semibold hover:opacity-75 transition-opacity cursor-pointer" style={{ color: textPri }}>
                Show explanation
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Toast
══════════════════════════════════════════════════════════════════ */
function Toast({ msg, ok, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, [onDone]);
  return (
    <div
      className="fixed bottom-6 right-6 z-[500] flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold animate-fade-in"
      style={{
        background: '#121215',
        color: '#F4F4F5',
        border: `1px solid ${ok ? 'rgba(107,191,151,0.45)' : 'rgba(217,119,119,0.45)'}`,
        boxShadow: '0 14px 32px -12px rgba(0,0,0,0.65)',
      }}
    >
      <span
        className="material-symbols-outlined text-sm"
        style={{ fontVariationSettings: "'FILL' 1", color: ok ? '#6BBF97' : '#D97777' }}
      >
        {ok ? 'check_circle' : 'info'}
      </span>
      {msg}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   Main Page
══════════════════════════════════════════════════════════════════ */
function PlanViewPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const navigate = useNavigate();
  const { user, isAuthenticated, updateUser } = useAuth();
  const userId = user?.id ?? 'guest';

  /* ── State ── */
  const [topicQueue, setTopicQueue] = useState([]);   // ordered array of topic ids
  const [currentIdx, setCurrentIdx] = useState(0);    // index into topicQueue
  const [completedSet, setCompletedSet] = useState(new Set()); // completed topic ids
  const [done, setDone] = useState(new Set()); // done problem ids
  const [verified, setVerified] = useState(new Set()); // lc-verified problem ids
  const [verifying, setVerifying] = useState(null);
  const [toast, setToast] = useState(null);
  const [loadingTopics, setLoadingTopics] = useState(true);
  const [, setCatalogVersion] = useState(0);

  useEffect(() => {
    let active = true;
    loadCurriculumCatalog().then(() => {
      if (active) setCatalogVersion((v) => v + 1);
    });
    return () => { active = false; };
  }, []);

  // URL parameters & Teaching Mode
  const [searchParams] = useSearchParams();
  const topicParam = searchParams.get('topic');
  const actionParam = searchParams.get('action');
  const tierParam = searchParams.get('tier');

  // Plan Customization & Drawer
  const [editPlanOpen, setEditPlanOpen] = useState(false);
  const [draftQueue, setDraftQueue] = useState([]);
  const [selectedToAdd, setSelectedToAdd] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('All');
  const [catalogLevel, setCatalogLevel] = useState('All');
  const [teachingMode, setTeachingMode] = useState(false);
  const [platformAnalytics, setPlatformAnalytics] = useState(null);

  /* ── Load connected platform data for prerequisite verification ── */
  useEffect(() => {
    if (isAuthenticated) {
      api.get('/analytics/dashboard/').then(setPlatformAnalytics).catch(() => { });
    }
  }, [isAuthenticated]);

  /* ── Check if fundamental topics are completed (in-app or via LeetCode/CF) ── */
  const checkFundamentalMastery = useCallback(() => {
    // 1. AlgoMind in-app progress
    const inAppFundamentalCount = ['arrays', 'two-pointers', 'hash-tables'].filter(id => completedSet.has(id)).length;
    if (inAppFundamentalCount >= 2) {
      return { mastered: true, reason: 'Completed on AlgoMind', source: 'AlgoMind' };
    }

    // 2. Connected LeetCode or Codeforces profile inspection
    const platforms = platformAnalytics?.platforms || [];
    const lc = platforms.find(p => p.platform_name?.toLowerCase() === 'leetcode');
    const cf = platforms.find(p => p.platform_name?.toLowerCase() === 'codeforces');

    const lcSolved = lc?.stats?.problems_solved || 0;
    const cfSolved = cf?.stats?.problems_solved || 0;
    const topicStats = lc?.topic_stats || [];

    const hasArrayOrTwoPointer = topicStats.some(t => {
      const slug = (t.topic_slug || '').toLowerCase();
      return (slug.includes('array') || slug.includes('two-pointer') || slug.includes('hash')) && (t.problems_solved || 0) >= 15;
    });

    if (hasArrayOrTwoPointer || lcSolved >= 50 || cfSolved >= 50) {
      const platName = lc ? 'LeetCode' : 'Codeforces';
      const handle = lc?.handle || cf?.handle;
      return {
        mastered: true,
        reason: `Verified via ${platName} (@${handle})`,
        source: platName,
        handle
      };
    }

    return {
      mastered: false,
      reason: 'Fundamental prerequisites (Arrays, Two Pointers, Hash Tables) required first.'
    };
  }, [completedSet, platformAnalytics]);

  /* ── Load or build progress from backend + localStorage ── */
  useEffect(() => {
    const init = async () => {
      setLoadingTopics(true);
      // Try localStorage first
      const saved = loadProgress(userId);

      if (saved) {
        setTopicQueue(saved.queue ?? []);
        setCurrentIdx(saved.currentIdx ?? 0);
        setCompletedSet(new Set(saved.completed ?? []));
        setDone(new Set(saved.done ?? []));
        setVerified(new Set(saved.verified ?? []));
        setLoadingTopics(false);
        return;
      }

      // First visit — build queue from backend
      let queue = DEFAULT_QUEUE;
      if (isAuthenticated) {
        try {
          const res = await api.get('/analytics/weak-areas/');
          const areas = res?.weak_areas ?? [];
          if (areas.length > 0) queue = buildQueue(areas);
        } catch { /* keep default */ }
      }
      queue = ['arrays-1', ...queue.filter((id) => id !== 'arrays-1')];
      try { localStorage.setItem(`algomind_arrays_default_v1_${userId}`, 'true'); } catch { }
      setTopicQueue(queue);
      setCurrentIdx(0);
      setLoadingTopics(false);
      saveProgress(userId, { queue, currentIdx: 0, completed: [], done: [], verified: [] });
    };
    init();
  }, [userId, isAuthenticated]);

  /* ── Persist on change ── */
  const saveRef = useRef(false);
  useEffect(() => {
    if (!saveRef.current) { saveRef.current = true; return; }
    if (topicQueue.length === 0) return;
    saveProgress(userId, {
      queue: topicQueue,
      currentIdx,
      completed: [...completedSet],
      done: [...done],
      verified: [...verified],
    });
  }, [topicQueue, currentIdx, completedSet, done, verified, userId]);

  /* ── Handle incoming query parameters from Analytics or Dashboard ── */
  useEffect(() => {
    if (!topicParam || topicQueue.length === 0) return;
    const clean = topicParam.toLowerCase().trim();
    const isMasteredRequest = tierParam === 'mastered' || searchParams.get('mastery') === '2';

    let targetId = isMasteredRequest
      ? (SLUG_TO_MASTER_II[clean] || SLUG_TO_ID[clean] || clean)
      : (SLUG_TO_ID[clean] || clean);

    if (!TOPIC_MAP[targetId]) {
      targetId = SLUG_TO_ID[clean] || clean;
    }
    if (!TOPIC_MAP[targetId]) return;

    // Check if targetId is already in queue
    const foundIdx = topicQueue.indexOf(targetId);
    if (foundIdx !== -1) {
      setCurrentIdx(foundIdx);
    } else {
      // Safely insert topic at current priority position without corrupting or dropping other parts of the plan
      setTopicQueue(prev => {
        if (prev.includes(targetId)) return prev;
        const next = [...prev];
        next.splice(currentIdx, 0, targetId);
        return next;
      });
    }

    if (actionParam === 'teach' || topicParam) {
      setTeachingMode(true);
      setTimeout(() => {
        const el = document.getElementById('core-concept-heading');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  }, [topicParam, actionParam, tierParam, topicQueue.length]);

  /* ── Plan Customizer Handlers ── */
  const openPlanEditor = () => {
    setDraftQueue([...topicQueue]);
    setEditPlanOpen(true);
  };

  const moveUp = (idx) => {
    if (idx <= 0) return;
    setDraftQueue(prev => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[idx - 1];
      copy[idx - 1] = temp;
      return copy;
    });
  };

  const moveDown = (idx) => {
    setDraftQueue(prev => {
      if (idx >= prev.length - 1) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[idx + 1];
      copy[idx + 1] = temp;
      return copy;
    });
  };

  const removeTopic = (id) => {
    setDraftQueue(prev => {
      if (prev.length <= 1) return prev;
      return prev.filter(t => t !== id);
    });
  };

  const moveTowardsBack = (index) => {
    if (index >= draftQueue.length - 1) return;
    setDraftQueue(prev => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(index + 1, 0, item);
      return next;
    });
  };

  const addSpecificTopic = (topicIdToAdd) => {
    if (!topicIdToAdd || draftQueue.includes(topicIdToAdd)) return;
    const t = TOPIC_MAP[topicIdToAdd];
    const isComplex = t?.level === 'Advanced' || t?.level === 'Expert' || ['dp', 'graphs', 'trees', 'backtracking', 'trie', 'disjoint-set'].includes(topicIdToAdd);

    if (isComplex) {
      const mastery = checkFundamentalMastery();
      if (!mastery.mastered) {
        setToast({
          msg: `Prerequisite Note: "${t?.name || 'Topic'}" is an advanced topic. Fundamentals are recommended, but it has been added to your draft sequence.`,
          ok: false
        });
      } else {
        setToast({ msg: `Added "${t?.name || topicIdToAdd}" to your learning sequence.`, ok: true });
      }
    } else {
      setToast({ msg: `Added "${t?.name || topicIdToAdd}" to your learning sequence.`, ok: true });
    }

    setDraftQueue(prev => [...prev, topicIdToAdd]);
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return COMBINED_ALL_TOPICS.filter(t => {
      if (catalogCategory !== 'All' && t.category !== catalogCategory) return false;
      if (catalogLevel !== 'All' && t.level !== catalogLevel) return false;
      if (!q) return true;
      const matchName = t.name?.toLowerCase().includes(q);
      const matchCat = t.category?.toLowerCase().includes(q);
      const matchSlugs = t.slugs?.some(s => s.toLowerCase().includes(q));
      const matchIdeas = t.theory?.keyIdeas?.some(k => k.toLowerCase().includes(q));
      return matchName || matchCat || matchSlugs || matchIdeas;
    });
  }, [catalogSearch, catalogCategory, catalogLevel]);

  const addTopicToPlan = () => {
    if (!selectedToAdd) return;
    if (draftQueue.includes(selectedToAdd)) return;

    const t = TOPIC_MAP[selectedToAdd];
    const isComplex = t?.level === 'Advanced' || t?.level === 'Expert' || ['dp', 'graphs', 'trees', 'backtracking', 'trie', 'disjoint-set'].includes(selectedToAdd);

    if (isComplex) {
      const mastery = checkFundamentalMastery();
      if (!mastery.mastered) {
        setToast({ msg: `Prerequisite Required: Complete fundamental topics (Arrays, Two Pointers, Hash Tables) first or verify via LeetCode.`, ok: false });
        return;
      }
    }

    setDraftQueue(prev => [...prev, selectedToAdd]);
    setSelectedToAdd('');
  };

  const handleAutoReform = () => {
    setDraftQueue(prev => autoReformQueue(prev));
  };

  const saveCustomPlan = () => {
    if (draftQueue.length === 0) return;
    setTopicQueue(draftQueue);
    const newIdx = draftQueue.indexOf(topicId);
    setCurrentIdx(newIdx !== -1 ? newIdx : 0);
    saveProgress(userId, {
      queue: draftQueue,
      currentIdx: newIdx !== -1 ? newIdx : 0,
      completed: [...completedSet],
      done: [...done],
      verified: [...verified],
    });
    setEditPlanOpen(false);
    setToast({ msg: 'Learning plan sequence updated!', ok: true });
  };

  /* ── Derived ── */
  const topicId = topicQueue[currentIdx] ?? topicQueue[0] ?? DEFAULT_QUEUE[0];
  const topic = TOPIC_MAP[topicId] ?? TOPIC_MAP[DEFAULT_QUEUE[0]];

  // Compulsory progress: only LeetCode-verified counts (no manual cheating)
  const compDone = topic ? topic.compulsory.filter(p => verified.has(p.id)).length : 0;
  const allCompDone = topic ? compDone === topic.compulsory.length : false;

  // Master II status: topic is an advanced level 2 or 3 module
  const isMasterII = topic ? (topic.id.endsWith('-2') || topic.id === 'dp-3') : false;

  /* ── Handlers ── */
  const [slidingDownIds, setSlidingDownIds] = useState(() => new Set());
  const [shiftingUpActive, setShiftingUpActive] = useState(false);

  const triggerQuestionSlide = useCallback((id) => {
    // Only slide when at least one OTHER unsolved row exists in the same group
    const compList = topic?.compulsory || [];
    const optList = topic?.optional || [];
    const inComp = compList.some((p) => p.id === id);
    const inOpt = optList.some((p) => p.id === id);
    const hasOtherUnsolved = inComp
      ? compList.some((p) => p.id !== id && !verified.has(p.id))
      : inOpt
        ? optList.some((p) => p.id !== id && !done.has(p.id))
        : false;
    if (!hasOtherUnsolved) return;

    setSlidingDownIds(new Set([id]));
    setShiftingUpActive(true);
    setTimeout(() => {
      setSlidingDownIds(new Set());
      setShiftingUpActive(false);
    }, 680);
  }, [topic, verified, done]);

  const toggleDone = (id) => {
    const marking = !done.has(id);
    setDone(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
    if (marking) triggerQuestionSlide(id);
  };

  const verifyProblem = useCallback(async (problem) => {
    if (!isAuthenticated) { setToast({ msg: 'Sign in to verify with LeetCode', ok: false }); return; }
    setVerifying(problem.id);
    try {
      const res = await api.post('/analytics/verify-solved/', {
        platform: 'leetcode',
        slug: problem.slug,
        difficulty: problem.difficulty,
        is_plan: true
      });
      if (res.verified) {
        setVerified(prev => new Set([...prev, problem.id]));
        setDone(prev => new Set([...prev, problem.id]));
        triggerQuestionSlide(problem.id);
        if (res.already_credited) {
          setToast({ msg: `${problem.title} verified! (Already credited, no points on resubmission)`, ok: true });
        } else {
          const defaultPts = problem.difficulty === 'Hard' ? 7 : problem.difficulty === 'Medium' ? 6 : 5;
          setToast({ msg: `${problem.title} verified! +${res.points_awarded || defaultPts} rating awarded!`, ok: true });
          if (res.new_rating && updateUser) updateUser({ rating: res.new_rating });
        }
      } else {
        setToast({ msg: res.detail ?? 'Not found in recent submissions. Solve on LeetCode first.', ok: false });
      }
    } catch (e) {
      setToast({ msg: e?.detail ?? 'Verification failed. Check your LeetCode handle in Settings.', ok: false });
    } finally {
      setVerifying(null);
    }
  }, [isAuthenticated, updateUser, triggerQuestionSlide]);

  const goNext = useCallback(() => {
    if (!allCompDone) return;
    // Mark current topic as completed
    const newCompleted = new Set([...completedSet, topicId]);
    setCompletedSet(newCompleted);

    // Call backend to award +15 rating for plan completion
    if (isAuthenticated) {
      api.post('/auth/award-plan-completion/', { topic_id: topicId })
        .then(d => {
          if (d.awarded > 0) {
            setToast({ msg: 'Topic plan completed! +15 rating bonus awarded!', ok: true });
            if (d.new_rating && updateUser) updateUser({ rating: d.new_rating });
          }
        })
        .catch(() => { });
    }

    // Extend queue if running low
    let newQueue = [...topicQueue];
    if (currentIdx >= newQueue.length - 2) {
      const extra = extendQueue(newQueue, newCompleted);
      newQueue = [...newQueue, ...extra];
      setTopicQueue(newQueue);
    }

    setCurrentIdx(i => i + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [allCompDone, topicId, completedSet, topicQueue, currentIdx]);

  /* ── Auto-verify when AlgoMind extension detects an Accepted submission ── */
  const extVerifySentRef = useRef(new Set());
  useEffect(() => {
    const requestPending = () => {
      try {
        window.postMessage({ type: 'ALGOMIND_CONSUME_PENDING_ACCEPTED' }, '*');
      } catch { }
    };

    const onMessage = (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || data.type !== 'ALGOMIND_SUBMISSION_ACCEPTED') return;
      const src = String(data.source || '').toLowerCase();
      if (src === 'challenge' || src === 'assignment' || src === 'exam' || data.blockedInChallenge) return;
      const acceptedSlug = String(data.slug || '').trim().toLowerCase();
      if (!acceptedSlug) return;

      const candidateTopics = [
        topic,
        ...topicQueue.map((id) => TOPIC_MAP[id]).filter(Boolean),
      ].filter(Boolean);

      for (const t of candidateTopics) {
        const match = [...(t.compulsory || []), ...(t.optional || [])].find(
          (p) => (p.slug || '').toLowerCase() === acceptedSlug
        );
        if (match) {
          setVerified((prev) => new Set([...prev, match.id]));
          setDone((prev) => new Set([...prev, match.id]));
          triggerQuestionSlide(match.id);
          if (isAuthenticated && !verified.has(match.id) && !extVerifySentRef.current.has(acceptedSlug)) {
            extVerifySentRef.current.add(acceptedSlug);
            setTimeout(() => {
              api.post('/analytics/verify-solved/', {
                platform: data.platform || 'leetcode',
                slug: acceptedSlug,
                difficulty: (match.difficulty || 'medium').toLowerCase(),
                is_plan: true,
              }).then((res) => {
                if (res?.new_rating && updateUser) updateUser({ rating: res.new_rating });
              }).catch(() => { });
            }, 2500);
          }
          break;
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') requestPending();
    };
    window.addEventListener('message', onMessage);
    document.addEventListener('visibilitychange', onVisibility);
    requestPending();
    return () => {
      window.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [topic, topicQueue, isAuthenticated, verified, updateUser]);

  const [tutorEvent, setTutorEvent] = useState(null);
  const mentorInputRef = useRef(null);
  const handleTutorActivity = useCallback(({ message, persist = false }) => {
    setTutorEvent({ id: Date.now(), message, persist });
  }, []);
  const focusMentorInput = useCallback(() => {
    if (mentorInputRef.current) {
      mentorInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => mentorInputRef.current?.focus(), 220);
    }
  }, []);

  /* ── Infinite Topic Content Slides (same topic, deeper angles) ── */
  const topicSlides = useMemo(() => {
    if (!topic) return [];
    const baseIdeas = Array.isArray(topic.theory?.keyIdeas) ? topic.theory.keyIdeas : [];
    const compList = Array.isArray(topic.compulsory) ? topic.compulsory : [];

    const DEEP_DIVES = {
      'arrays-1': [
        {
          tag: 'Pattern Breakdown',
          title: 'How to Spot the Right Array Technique',
          body: `Most array problems collapse into one pass once you pick the right invariant.

**Subarray sum equals K:** Negative numbers break sliding window, so switch to **prefix sum + hashmap** storing how many times each running sum appeared.

**Product except self:** Replace division with a left-to-right prefix pass and a right-to-left suffix pass in the output array.

**Maximum subarray:** If extending the previous subarray makes the sum smaller than starting fresh at \`nums[i]\`, restart here (Kadane's rule).`,
          keyIdeas: [
            'Negatives present → prefix sum + map',
            'Sorted / all non-negative → two pointers',
            'Global best over contiguous range → Kadane',
            'In-place constraint → read/write pointers',
          ],
        },
        {
          tag: 'Complexity & Pitfalls',
          title: 'Invariants, Edge Cases & Trade-offs',
          body: `Array bugs almost always happen at boundaries rather than the core formula.

**Seed the prefix map:** Initialize \`count[0] = 1\` so subarrays starting at index \`0\` are counted on the very first match.

**All-negative inputs:** Never initialize \`maxSum = 0\` in Kadane's algorithm — seed both \`current\` and \`best\` with \`nums[0]\`.

**In-place rotation:** Reverse the whole array, then reverse \`[0, k-1]\` and \`[k, n-1]\`. Always normalize \`k = k % n\` first to avoid out-of-bounds swaps.`,
          keyIdeas: [
            'Prefix sum builds in O(n), queries in O(1)',
            'Kadane runs in O(n) time, O(1) space',
            'Always guard empty arrays & k = k % n',
            'Check integer overflow on running sums',
          ],
        },
      ],
      'dp-1': [
        {
          tag: 'Pattern Breakdown',
          title: 'From Brute Force to DP in 3 Steps',
          body: `Write the plain recursive decision first, then remove repeated work.

**1. Define state:** Decide the minimum parameters needed to represent a subproblem (e.g., index \`i\`, remaining \`amount\`).

**2. Write transition:** Express \`dp[state]\` purely in terms of smaller states — e.g., take vs. skip.

**3. Pick traversal order:** Tabulate from base cases upward so every dependency is already computed when you read it.`,
          keyIdeas: [
            'Start with recursion before tabulating',
            'Memoize whenever states repeat',
            'Track base cases explicitly first',
            'Drop to rolling variables when safe',
          ],
        },
        {
          tag: 'Complexity & Pitfalls',
          title: 'Avoiding Off-by-One & Bad Sentinels',
          body: `**Sentinel choice:** Use \`amount + 1\` instead of \`Infinity\` or \`INT_MAX\` when minimizing coins so adding \`+ 1\` never overflows.

**Unreachable states:** Return \`-1\` if the final cell still equals your sentinel.

**Loop order matters:** In unbounded knapsack / coin change, iterating amounts outside vs. coins outside distinguishes combinations from permutations.`,
          keyIdeas: [
            'Time = (# states) × (transition cost)',
            'Never add 1 to MAX_INT sentinel',
            'Check dp[0] meaning before looping',
            'Space drops from O(n) to O(1) on 1D recurrences',
          ],
        },
      ],
      'graphs-1': [
        {
          tag: 'Pattern Breakdown',
          title: 'Choosing Between BFS, DFS & Multi-Source',
          body: `**Unweighted shortest path:** Use **BFS** — the first time you dequeue a node, you reached it in the fewest edges.

**Simultaneous spreading:** Push every starting source (e.g., all rotten oranges) into the queue at minute 0 for **multi-source BFS**.

**Cycles & ordering:** Directed graphs need 3 states (\`unvisited\`, \`visiting\`, \`done\`) in DFS, or indegree tracking with Kahn's BFS.`,
          keyIdeas: [
            'Shortest unweighted hops → BFS',
            'Multiple starts at t=0 → multi-source BFS',
            'Flood fill / components → DFS or BFS',
            'Dependencies / cycles → Kahn or 3-color DFS',
          ],
        },
        {
          tag: 'Complexity & Pitfalls',
          title: 'Visited Timing & Cycle Safety',
          body: `**Mark visited on enqueue, not dequeue:** Marking after popping causes the same neighbor to be pushed multiple times and blows up memory.

**Directed vs. undirected cycles:** In undirected graphs, simply ignore the parent edge. In directed graphs, reaching a previously finished node is fine — only hitting a node currently in the recursion stack is a cycle.

**Grid bounds:** Keep a single \`dirs = [[1,0],[-1,0],[0,1],[0,-1]]\` array to avoid copy-paste coordinate typos.`,
          keyIdeas: [
            'Adjacency list traversal is O(V + E)',
            'Mark visited when pushing into queue',
            'Distinguish visiting vs. visited in directed DFS',
            'Check disconnected components in outer loop',
          ],
        },
      ],
    };

    const slides = [
      {
        tag: isMasterII ? 'Master II Core' : 'Core Concept',
        badge: topic.level,
        title: topic.theory.title,
        body: topic.theory.body,
        keyIdeas: baseIdeas,
      },
    ];

    if (DEEP_DIVES[topic.id]) {
      slides.push(...DEEP_DIVES[topic.id]);
    } else {
      const ideaFocus = baseIdeas.slice(0, 2).join(' and ') || topic.name;
      slides.push({
        tag: 'Pattern Breakdown',
        title: `When to Apply ${topic.name}`,
        body: `Recognize **${topic.name}** problems by looking at the constraints and what must stay true across each step.

**Core mental model:** Anchor your solution around **${ideaFocus}**. Before coding, write down the invariant that holds after processing index \`i\` or node \`u\`.

**Step-by-step workflow:** Sketch a tiny 3–5 element example by hand, trace state transitions manually, then verify the brute-force bottleneck you are eliminating.`,
        keyIdeas: baseIdeas.length >= 2
          ? baseIdeas.map((idea, idx) => `Step ${idx + 1}: ${idea}`)
          : [
              `Identify the invariant for ${topic.name}`,
              'Trace a minimal example by hand first',
              'Spot redundant work in brute force',
              'Verify termination & base cases',
            ],
      });

      slides.push({
        tag: 'Complexity & Pitfalls',
        title: `Edge Cases & Trade-offs in ${topic.name}`,
        body: `**Check boundaries first:** Empty input, single-element input, duplicate values, and maximum constraints almost always expose subtle bugs faster than large random tests.

**Separate correctness from optimization:** Confirm your state transition handles every case cleanly before trimming extra memory or combining loops.

**Watch time/space balance:** Compare naive nested loops against the structure provided by **${topic.name}** so you can explain the trade-off clearly during review.`,
        keyIdeas: [
          'Test empty & single-element inputs',
          'Check duplicate values and ties',
          'Verify integer bounds and overflow',
          'Keep code simple before micro-optimizing',
        ],
      });
    }

    const withNotes = compList.filter((p) => p.hint || p.explanation);
    if (withNotes.length > 0) {
      slides.push({
        tag: 'Applied Walkthrough',
        title: `Practice Clues — ${topic.name}`,
        body: withNotes
          .slice(0, 3)
          .map(
            (p) =>
              `**${p.title}${p.number ? ` (#${p.number})` : ''}:** ${p.hint || ''} ${p.explanation ? p.explanation : ''}`.trim()
          )
          .join('\n\n'),
        keyIdeas: withNotes.slice(0, 4).map((p) => `${p.title} · ${p.difficulty}`),
      });
    }

    return slides;
  }, [topic, isMasterII]);

  const [slideIdx, setSlideIdx] = useState(0);
  const [slideDir, setSlideDir] = useState('next'); // 'next' | 'prev'
  const [slideExiting, setSlideExiting] = useState(false);
  const slideTimerRef = useRef(null);

  useEffect(() => {
    setSlideIdx(0);
    setSlideDir('next');
    setSlideExiting(false);
    if (slideTimerRef.current) {
      clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
  }, [topic?.id]);

  useEffect(() => () => {
    if (slideTimerRef.current) clearTimeout(slideTimerRef.current);
  }, []);

  const goSlide = useCallback((delta) => {
    const len = topicSlides.length;
    if (len <= 1 || slideExiting) return;
    setSlideDir(delta >= 0 ? 'next' : 'prev');
    setSlideExiting(true);
    if (slideTimerRef.current) clearTimeout(slideTimerRef.current);
    slideTimerRef.current = setTimeout(() => {
      setSlideIdx((prev) => (prev + delta + len) % len);
      setSlideExiting(false);
    }, 145);
  }, [topicSlides.length, slideExiting]);

  const activeSlide = topicSlides[slideIdx] ?? topicSlides[0] ?? null;

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (e.key === 'ArrowRight') goSlide(1);
      else if (e.key === 'ArrowLeft') goSlide(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goSlide]);

  const askAI = useCallback((problem) => {
    const q = encodeURIComponent(`Help me understand and solve LeetCode #${problem.number || ''} "${problem.title}". Can you explain the approach?`);
    navigate(`/chatbot?ask=${q}`);
  }, [navigate]);

  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const surface = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 100%)';
  const surfLow = isDark ? '#18181B' : '#F4F4F6';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const okBg = isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)';
  const okBorder = isDark ? 'rgba(95,168,133,0.32)' : 'rgba(47,133,90,0.26)';
  const accent = isDark ? '#A78BFA' : '#7C3AED';

  /* ── Loading state ── */
  if (loadingTopics || !topic) {
    return (
      <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
        <div className="flex items-center justify-center h-64">
          <div
            className="w-7 h-7 border-2 border-t-transparent rounded-full animate-spin"
            style={{ borderColor: textPri, borderTopColor: 'transparent' }}
          />
        </div>
      </DashboardLayout>
    );
  }

  const rowProps = { isDark, border, textPri, textSec, verifying, onVerify: verifyProblem };
  const isLastInQueue = currentIdx >= topicQueue.length - 1;
  const nextTopic = TOPIC_MAP[topicQueue[currentIdx + 1]];

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="max-w-6xl mx-auto pb-16 px-1 sm:px-2">

        {/* ── Topic Strip: Full Complete Plan Order Visible (No native scrollbar) ── */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none no-scrollbar flex-grow min-w-0 pr-2 select-none [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {/* Completed count badge */}
            {completedSet.size > 0 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
                style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}>
                <span className="material-symbols-outlined" style={{ fontSize: '13px', fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                {completedSet.size} done
              </div>
            )}

            {/* Complete learning plan sequence — Revisit past topics allowed, jumping ahead locked */}
            {topicQueue.map((id, idx) => {
              const t = TOPIC_MAP[id];
              if (!t) return null;
              const isActive = idx === currentIdx;
              const isPast = completedSet.has(id);
              const isMaster2 = id.endsWith('-2') || id === 'dp-3';
              const isLocked = !isPast && !isActive && (idx > currentIdx);

              const handleTopicClick = () => {
                if (isActive) return;
                if (isPast || idx <= currentIdx) {
                  setCurrentIdx(idx);
                  return;
                }
                setToast({
                  msg: `Topic #${idx + 1} (${t.name}) is locked. Complete Topic #${currentIdx + 1} (${TOPIC_MAP[topicQueue[currentIdx]]?.name}) first.`,
                  ok: false
                });
              };

              return (
                <button
                  key={`${id}-${idx}`}
                  onClick={handleTopicClick}
                  className="plan-btn-flow flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                  style={{
                    background: isActive ? btnBg : surfLow,
                    color: isActive ? btnFg : isPast ? textPri : textSec,
                    border: `1px solid ${isActive ? (isDark ? 'transparent' : 'rgba(9,9,11,0.16)') : border}`,
                    boxShadow: isActive && !isDark ? '0 2px 8px -2px rgba(9,9,11,0.10)' : 'none',
                    cursor: isLocked ? 'not-allowed' : 'pointer',
                    opacity: isLocked ? 0.5 : 1,
                  }}
                  title={isLocked ? `Topic #${idx + 1} (${t.name}) is locked. Complete Topic #${currentIdx + 1} first.` : (isPast ? `Review #${idx + 1} (${t.name})` : t.name)}
                >
                  {isPast ? (
                    <span className="material-symbols-outlined text-xs" style={{ fontVariationSettings: "'FILL' 1", color: okColor }}>check_circle</span>
                  ) : isLocked ? (
                    <span className="material-symbols-outlined text-xs opacity-70">lock</span>
                  ) : (
                    <span className="opacity-60 font-mono text-[11px]">#{idx + 1}</span>
                  )}
                  <span>{t.name}</span>
                  {isMaster2 && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase"
                      style={{ background: isActive ? (isDark ? 'rgba(9,9,11,0.12)' : 'rgba(9,9,11,0.06)') : (isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)'), color: isActive ? btnFg : accent }}>
                      Master II
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={openPlanEditor}
            className="plan-btn-flow flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
            style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>
            <span className="material-symbols-outlined text-sm">tune</span>
            <span>Edit Plan</span>
          </button>
        </div>

        {/* ── Active Teaching Session Banner ── */}
        {teachingMode && (
          <div className="rounded-2xl p-5 mb-6 border"
            style={{ background: surface, borderColor: border }}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-sm" style={{ color: textPri }}>
                  {isMasterII ? 'workspace_premium' : 'school'}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: textSec }}>
                  {isMasterII ? 'Master II Advanced Track' : 'Guided Teaching Session'}
                </span>
              </div>
              <button
                onClick={() => setTeachingMode(false)}
                className="text-xs font-medium px-2.5 py-1 rounded-md hover:opacity-75 transition-opacity cursor-pointer"
                style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}>
                Dismiss
              </button>
            </div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h3 className="text-sm font-semibold" style={{ color: textPri }}>
                {isMasterII ? `Master II · ${topic.name}` : `Learning ${topic.name}`}
              </h3>
              {isMasterII && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                  style={{ background: isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)', color: accent }}>
                  Hard &amp; Advanced
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: textSec }}>
              {isMasterII
                ? 'Foundational mastery verified. This module focuses on advanced techniques, Hard constraints, and state optimizations.'
                : 'Review the concept and key ideas below, ask questions by text or voice, then complete the verified practice set.'}
            </p>

            {!isMasterII && (topic.level === 'Advanced' || topic.level === 'Expert' || topic.id === 'dp-1' || topic.id === 'graphs-1') && !completedSet.has('arrays-1') && (
              <div className="mt-3.5 p-3 rounded-xl border flex items-start gap-2.5"
                style={{ background: isDark ? 'rgba(217,119,119,0.08)' : 'rgba(184,50,50,0.06)', borderColor: isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)' }}>
                <span className="material-symbols-outlined text-base shrink-0 mt-0.5" style={{ color: isDark ? '#D97777' : '#B83232' }}>warning</span>
                <div className="text-xs" style={{ color: textPri }}>
                  <strong style={{ color: isDark ? '#D97777' : '#B83232' }}>Prerequisite Note:</strong> {topic.name} is {topic.level}. Solidify Arrays, Recursion, and Two Pointers first if needed.
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Unified Teaching Box: Topic Summary (infinite < > slides) + Inline Q&A (with Audio) ── */}
        <section className="mb-10">
          <div className="rounded-2xl overflow-hidden" style={{ background: surface, border: `1px solid ${border}` }}>
            {/* Top half: Longer Topic Summary with infinite < > navigation */}
            <div className="p-6 sm:p-7 min-h-[320px] sm:min-h-[360px] flex flex-col justify-between overflow-hidden">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center mt-0.5"
                    style={{ background: surfLow, border: `1px solid ${border}` }}
                  >
                    <span className="material-symbols-outlined" style={{ color: textPri, fontSize: '18px' }}>menu_book</span>
                  </div>
                  <div
                    key={`head-${slideIdx}`}
                    className={`flex-grow min-w-0 plan-slide-content ${
                      slideExiting
                        ? (slideDir === 'next' ? 'plan-slide-exit-next' : 'plan-slide-exit-prev')
                        : (slideDir === 'next' ? 'plan-slide-enter-next' : 'plan-slide-enter-prev')
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: textSec }}>
                        {activeSlide?.tag || (isMasterII ? 'Master II Core' : 'Core Concept')}
                      </p>
                      <span className="text-[11px] px-2 py-0.5 rounded-md font-medium"
                        style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>
                        {topic.level}
                      </span>
                    </div>
                    <h2 className="text-lg font-headline font-bold tracking-tight" style={{ color: textPri }}>
                      {activeSlide?.title || topic.theory.title}
                    </h2>
                  </div>
                </div>

                {/* Milo Tutor inside top-right corner of the box (hat + teaching cane) */}
                <MiloTutorPeek
                  isDark={isDark}
                  topicName={topic?.name}
                  tutorEvent={tutorEvent}
                  onAskFocus={focusMentorInput}
                />
              </div>

              <div
                key={`body-${slideIdx}`}
                className={`flex-grow flex flex-col justify-between plan-slide-content ${
                  slideExiting
                    ? (slideDir === 'next' ? 'plan-slide-exit-next' : 'plan-slide-exit-prev')
                    : (slideDir === 'next' ? 'plan-slide-enter-next' : 'plan-slide-enter-prev')
                }`}
              >
                <p className="text-[13px] leading-[1.85] whitespace-pre-line" style={{ color: textSec }}>
                  {(activeSlide?.body || topic.theory.body).split(/(\*\*.*?\*\*|`[^`]+`)/g).map((part, i) => {
                    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                      return (
                        <strong key={i} style={{ color: textPri, fontWeight: 600 }}>
                          {part.slice(2, -2)}
                        </strong>
                      );
                    }
                    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
                      return (
                        <code
                          key={i}
                          className="font-mono text-[12px] px-1.5 py-0.5 rounded"
                          style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                        >
                          {part.slice(1, -1)}
                        </code>
                      );
                    }
                    return part;
                  })}
                </p>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(activeSlide?.keyIdeas || topic.theory.keyIdeas).map((idea, i) => (
                    <div key={i} className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl"
                      style={{ background: surfLow, border: `1px solid ${border}` }}>
                      <span className="material-symbols-outlined shrink-0" style={{ fontSize: '14px', color: textSec }}>subdirectory_arrow_right</span>
                      <span className="text-xs font-medium" style={{ color: textPri }}>{idea}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Compact infinite < > slide navigation */}
              {topicSlides.length > 1 && (
                <div className="mt-5 flex items-center justify-end gap-2">
                  <span className="text-[11px] font-mono mr-1 select-none" style={{ color: textSec }}>
                    {String(slideIdx + 1).padStart(2, '0')} / {String(topicSlides.length).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => goSlide(-1)}
                    aria-label="Previous concept note"
                    className="plan-btn-flow w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
                    style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 18l-6-6 6-6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => goSlide(1)}
                    aria-label="Next concept note"
                    className="plan-btn-flow w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
                    style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Bottom half: Embedded Ask Question + Audio (IMAIRA+-ported STT/TTS) */}
            <TeachingMentorPanel
              topic={topic}
              isDark={isDark}
              user={user}
              embedded
              inputRef={mentorInputRef}
              onTutorActivity={handleTutorActivity}
            />
          </div>

          <button
            type="button"
            onClick={() => navigate('/chatbot')}
            className="mt-3.5 inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-75 cursor-pointer"
            style={{ color: textSec }}
          >
            <span>Open full mentor chat</span>
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>arrow_forward</span>
          </button>
        </section>

        {/* ── Compulsory problems ── */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] mb-0.5" style={{ color: textSec }}>Required</p>
              <h3 className="text-base font-headline font-bold" style={{ color: textPri }}>Practice Problems</h3>
            </div>
            <span className="text-xs font-mono font-medium px-3 py-1 rounded-lg"
              style={{ background: allCompDone ? okBg : surfLow, color: allCompDone ? okColor : textSec, border: `1px solid ${allCompDone ? okBorder : border}` }}>
              {compDone}/{topic.compulsory.length} done
            </span>
          </div>

          <div className="space-y-2.5">
            {[
              ...topic.compulsory.filter(p => !verified.has(p.id)),
              ...topic.compulsory.filter(p => verified.has(p.id)),
            ].map(p => (
              <ProblemRow
                key={p.id}
                problem={p}
                isDone={verified.has(p.id)}
                isVerified={verified.has(p.id)}
                isSlidingDown={slidingDownIds.has(p.id)}
                isShiftingUp={shiftingUpActive && !verified.has(p.id)}
                onAsk={() => askAI(p)}
                {...rowProps}
              />
            ))}
          </div>

          <p className="mt-3 text-xs" style={{ color: textSec }}>
            Solved problems sync automatically with the optional companion extension, or click Check to verify directly.
          </p>
        </section>

        {/* ── Optional problems ── */}
        {topic.optional.length > 0 && (
          <section className="mb-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-grow h-px" style={{ background: border }} />
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] shrink-0" style={{ color: textSec }}>Extra Practice — Same Topic</p>
              <div className="flex-grow h-px" style={{ background: border }} />
            </div>
            <div className="space-y-2.5">
              {[
                ...topic.optional.filter(p => !done.has(p.id)),
                ...topic.optional.filter(p => done.has(p.id)),
              ].map(p => (
                <ProblemRow
                  key={p.id}
                  problem={p}
                  isDone={done.has(p.id)}
                  isVerified={verified.has(p.id)}
                  isSlidingDown={slidingDownIds.has(p.id)}
                  isShiftingUp={shiftingUpActive && !done.has(p.id)}
                  onToggle={() => toggleDone(p.id)}
                  onAsk={() => askAI(p)}
                  {...rowProps}
                />
              ))}
            </div>
          </section>
        )}

        {/* ── Next CTA ── */}
        <div
          className="rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          style={{ background: surface, border: `1px solid ${border}` }}
        >
          <div>
            {!allCompDone && (
              <p className="text-xs font-medium mb-1" style={{ color: isDark ? '#D4A85E' : '#A16207' }}>
                Complete all required problems to unlock the next topic
              </p>
            )}
            <p className="text-sm font-semibold" style={{ color: textPri }}>
              {isLastInQueue
                ? 'End of current queue'
                : nextTopic
                  ? `Up next: ${nextTopic.name}`
                  : 'All queued topics done'}
            </p>
            <p className="text-xs mt-0.5" style={{ color: textSec }}>
              {nextTopic ? nextTopic.level : 'Add more topics via Edit Plan'}
            </p>
          </div>

          <button
            onClick={goNext}
            disabled={!allCompDone}
            className="plan-btn-flow flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-xs shrink-0 whitespace-nowrap"
            style={{
              background: btnBg,
              color: btnFg,
              border: `1px solid ${border}`,
              opacity: allCompDone ? 1 : 0.4,
              cursor: allCompDone ? 'pointer' : 'not-allowed',
            }}
          >
            Next Topic
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>arrow_forward</span>
          </button>
        </div>

      </div>

      {/* ── Edit Plan Modal Dialog (Full Responsive Apple/Fluent Layout with 320+ Catalog & Search) ── */}
      {editPlanOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md animate-fade-in">
          <div
            className="w-full max-w-5xl h-[92vh] max-h-[850px] flex flex-col rounded-2xl shadow-2xl relative border overflow-hidden"
            style={{ background: isDark ? '#121215' : '#F5F5F7', borderColor: border }}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b shrink-0" style={{ borderColor: border }}>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}>
                  <span className="material-symbols-outlined text-lg">auto_stories</span>
                </div>
                <div>
                  <h3 className="text-sm font-headline font-bold" style={{ color: textPri }}>
                    Curriculum Plan Manager
                  </h3>
                  <p className="text-xs" style={{ color: textSec }}>
                    Assemble and reorder your personalized syllabus from 320+ topics
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-medium px-2.5 py-1 rounded-lg"
                  style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>
                  {draftQueue.length} in plan
                </span>
                <button
                  onClick={() => setEditPlanOpen(false)}
                  className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                  style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>
            </div>

            {/* Main Content: Split Columns (Active Sequence on Left, 320+ Searchable Catalog on Right) */}
            <div className="flex-grow grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">

              {/* Left Column: Active Learning Sequence (5 cols) */}
              <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r flex flex-col min-h-0 p-4 sm:p-5"
                style={{ borderColor: border, background: isDark ? 'rgba(0,0,0,0.22)' : 'rgba(9,9,11,0.015)' }}>
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: textSec }}>
                    Active Sequence ({draftQueue.length})
                  </span>
                  <button
                    onClick={handleAutoReform}
                    className="text-xs font-medium hover:opacity-75 flex items-center gap-1 cursor-pointer"
                    style={{ color: textPri }}
                    title="Sort foundational prerequisites first"
                  >
                    <span className="material-symbols-outlined text-xs">auto_fix_high</span>
                    Auto-Order
                  </button>
                </div>

                {/* Scrollable list of draft queue topics */}
                <div className="flex-grow space-y-2 overflow-y-auto pr-1">
                  {draftQueue.map((id, idx) => {
                    const t = TOPIC_MAP[id];
                    if (!t) return null;
                    const isPast = completedSet.has(id);
                    return (
                      <div
                        key={`${id}-${idx}`}
                        className="flex items-center justify-between p-2.5 rounded-xl border transition-gpu"
                        style={{ background: isDark ? '#161619' : '#FFFFFF', borderColor: border }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-mono font-semibold w-6 shrink-0" style={{ color: textSec }}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: textPri }}>
                              {t.name}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="text-[11px] px-1.5 py-0.5 rounded font-medium"
                                style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}
                              >
                                {t.category || 'DSA'}
                              </span>
                              <span className="text-[11px] px-1.5 py-0.5 rounded font-medium"
                                style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                              >
                                {t.level}
                              </span>
                              {isPast && (
                                <span className="text-[11px] font-medium flex items-center gap-0.5" style={{ color: okColor }}>
                                  <span className="material-symbols-outlined text-xs">check_circle</span>
                                  Done
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Reorder and Remove controls */}
                        <div className="flex items-center gap-0.5 shrink-0 ml-2">
                          <button
                            onClick={() => moveUp(idx)}
                            disabled={idx === 0}
                            className="p-1 rounded hover:opacity-80 disabled:opacity-20 cursor-pointer"
                            style={{ color: textSec }}
                            title="Move earlier"
                          >
                            <span className="material-symbols-outlined text-sm">arrow_upward</span>
                          </button>
                          <button
                            onClick={() => moveDown(idx)}
                            disabled={idx === draftQueue.length - 1}
                            className="p-1 rounded hover:opacity-80 disabled:opacity-20 cursor-pointer"
                            style={{ color: textSec }}
                            title="Move later"
                          >
                            <span className="material-symbols-outlined text-sm">arrow_downward</span>
                          </button>
                          <button
                            onClick={() => removeTopic(id)}
                            disabled={draftQueue.length <= 1}
                            className="p-1 rounded hover:opacity-80 disabled:opacity-20 cursor-pointer ml-1"
                            style={{ color: isDark ? '#D97777' : '#B83232' }}
                            title="Remove topic"
                          >
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: 320+ Topic Catalog & Search Bar (7 cols) */}
              <div className="lg:col-span-7 flex flex-col min-h-0 p-4 sm:p-5">

                {/* Search Bar & Instant Filter */}
                <div className="space-y-3 shrink-0 mb-3">
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg" style={{ color: textSec }}>
                      search
                    </span>
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Search 320+ topics (e.g., Red-Black Tree, Dijkstra, SOLID, Trie)..."
                      className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border outline-none transition-gpu"
                      style={{ background: surfLow, borderColor: border, color: textPri }}
                    />
                    {catalogSearch && (
                      <button
                        onClick={() => setCatalogSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs cursor-pointer"
                        style={{ color: textSec }}
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Category Pills Filter */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    {CURRICULUM_CATEGORIES.map(cat => {
                      const isSel = catalogCategory === cat;
                      return (
                        <button
                          key={cat}
                          onClick={() => setCatalogCategory(cat)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-gpu cursor-pointer shrink-0"
                          style={{
                            background: isSel ? btnBg : surfLow,
                            color: isSel ? btnFg : textSec,
                            border: `1px solid ${isSel ? (isDark ? 'transparent' : 'rgba(9,9,11,0.16)') : border}`
                          }}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>

                  {/* Level Filter Chips */}
                  <div className="flex items-center justify-between text-xs" style={{ color: textSec }}>
                    <span>Showing {filteredCatalog.length} of {COMBINED_ALL_TOPICS.length} topics</span>
                    <div className="flex items-center gap-1">
                      {['All', 'Foundation', 'Intermediate', 'Advanced', 'Expert'].map(lvl => (
                        <button
                          key={lvl}
                          onClick={() => setCatalogLevel(lvl)}
                          className={`px-1.5 py-0.5 rounded text-xs cursor-pointer ${catalogLevel === lvl ? 'font-semibold underline' : 'opacity-70 hover:opacity-100'}`}
                          style={{ color: catalogLevel === lvl ? textPri : textSec }}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Catalog Cards Scrollable Area */}
                <div className="flex-grow space-y-2 overflow-y-auto pr-1">
                  {filteredCatalog.slice(0, 50).map(t => {
                    const inPlan = draftQueue.includes(t.id);
                    return (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl border transition-gpu flex items-center justify-between gap-3"
                        style={{
                          background: isDark ? '#161619' : '#FFFFFF',
                          borderColor: inPlan ? okBorder : border
                        }}
                      >
                        <div className="min-w-0 flex-grow">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-semibold truncate" style={{ color: textPri }}>
                              {t.name}
                            </h4>
                            <span className="text-[11px] px-1.5 py-0.5 rounded font-medium"
                              style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                            >
                              {t.level}
                            </span>
                            <span className="text-[11px] font-medium" style={{ color: textSec }}>
                              {t.category}
                            </span>
                          </div>
                          <p className="text-xs opacity-80 mt-0.5 line-clamp-1" style={{ color: textSec }}>
                            {t.theory?.body || t.theory?.title}
                          </p>
                          {t.theory?.keyIdeas && (
                            <div className="flex items-center gap-1.5 mt-1 overflow-hidden">
                              {t.theory.keyIdeas.slice(0, 2).map((idea, i) => (
                                <span key={i} className="text-[11px] px-1.5 py-0.5 rounded truncate max-w-[160px]"
                                  style={{ background: surfLow, color: textSec }}>
                                  {idea}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Add / Added Button */}
                        <div className="shrink-0">
                          {inPlan ? (
                            <div className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border"
                              style={{ color: okColor, borderColor: okBorder, background: okBg }}>
                              <span className="material-symbols-outlined text-xs">check</span>
                              In Plan
                            </div>
                          ) : (
                            <button
                              onClick={() => addSpecificTopic(t.id)}
                              className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-gpu hover:opacity-85 cursor-pointer whitespace-nowrap"
                              style={{ background: btnBg, color: btnFg, border: `1px solid ${border}` }}
                            >
                              <span className="material-symbols-outlined text-xs">add</span>
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {filteredCatalog.length === 0 && (
                    <div className="text-center py-12" style={{ color: textSec }}>
                      <span className="material-symbols-outlined text-3xl mb-1 opacity-50">search_off</span>
                      <p className="text-xs font-semibold">No topics found matching "{catalogSearch}"</p>
                      <button
                        onClick={() => { setCatalogSearch(''); setCatalogCategory('All'); setCatalogLevel('All'); }}
                        className="mt-2 text-xs underline cursor-pointer"
                        style={{ color: textPri }}
                      >
                        Reset search filters
                      </button>
                    </div>
                  )}

                  {filteredCatalog.length > 50 && (
                    <p className="text-center text-xs py-2 opacity-60" style={{ color: textSec }}>
                      Showing top 50 results. Use the search bar to find specific topics among {filteredCatalog.length} matches.
                    </p>
                  )}
                </div>

              </div>

            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-between px-6 py-3.5 border-t shrink-0" style={{ borderColor: border }}>
              <div className="text-xs" style={{ color: textSec }}>
                Plan sequence: <strong style={{ color: textPri }}>{draftQueue.length} topics</strong> will be applied.
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setEditPlanOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium hover:opacity-80 cursor-pointer whitespace-nowrap"
                  style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}
                >
                  Cancel
                </button>
                <button
                  onClick={saveCustomPlan}
                  className="px-5 py-2 rounded-lg text-xs font-semibold transition-gpu hover:opacity-85 cursor-pointer whitespace-nowrap"
                  style={{ background: btnBg, color: btnFg, border: `1px solid ${border}` }}
                >
                  Save &amp; Apply Plan
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Toast */}
      {toast && <Toast msg={toast.msg} ok={toast.ok} onDone={() => setToast(null)} />}
    </DashboardLayout>
  );
}

export default PlanViewPage;
