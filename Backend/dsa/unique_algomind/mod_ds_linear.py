"""100 genuinely unique AlgoMind problems: Hash Table, Stack, Monotonic Stack, Queue, Deque, Linked List, Heap, Matrix."""
import collections, math, heapq, itertools

def _p(slug, title, diff, topic, tags, fn, params, stmt, solver, cases):
    return dict(slug=slug, title=title, diff=diff, topic=topic, tags=tags, fn=fn, params=params, statement=stmt, solver=solver, cases=cases)

def _c_arr():
    return [([2,1,5,6,2,3],), ([4,2,0,3,2,5],), ([1,2,3,4,5],), ([5,4,3,2,1],), ([7],), ([3,3,3],), ([1,3,2,4,1,5],), ([9,1,8,2,7],)]

def _c_mat():
    return [([[1,2,3],[4,5,6],[7,8,9]],), ([[1,2],[3,4]],), ([[5]],), ([[1,2,3,4],[5,6,7,8]],), ([[1,0,1],[0,1,0],[1,0,1]],), ([[-1,-2],[-3,-4]],), ([[1],[2],[3]],), ([[4,2,1],[3,9,5],[7,6,8]],)]

def _num_islands(g):
    if not g: return 0
    R, C = len(g), len(g[0]); vis = set(); cnt = 0
    for r in range(R):
        for c in range(C):
            if g[r][c] == 1 and (r, c) not in vis:
                cnt += 1; q = collections.deque([(r, c)]); vis.add((r, c))
                while q:
                    cr, cc = q.popleft()
                    for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)):
                        nr, nc = cr+dr, cc+dc
                        if 0<=nr<R and 0<=nc<C and g[nr][nc]==1 and (nr,nc) not in vis:
                            vis.add((nr,nc)); q.append((nr,nc))
    return cnt

def _max_island_area(g):
    if not g: return 0
    R, C = len(g), len(g[0]); vis = set(); best = 0
    for r in range(R):
        for c in range(C):
            if g[r][c] == 1 and (r, c) not in vis:
                area = 0; q = collections.deque([(r, c)]); vis.add((r, c))
                while q:
                    cr, cc = q.popleft(); area += 1
                    for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)):
                        nr, nc = cr+dr, cc+dc
                        if 0<=nr<R and 0<=nc<C and g[nr][nc]==1 and (nr,nc) not in vis:
                            vis.add((nr,nc)); q.append((nr,nc))
                best = max(best, area)
    return best

def _remove_k_digits(num, k):
    st = []
    for ch in num:
        while k > 0 and st and st[-1] > ch:
            st.pop(); k -= 1
        st.append(ch)
    if k > 0:
        st = st[:-k] if k < len(st) else []
    return ''.join(st).lstrip('0') or '0'

def _validate_stack_seq(pushed, popped):
    st = []; j = 0
    for x in pushed:
        st.append(x)
        while st and j < len(popped) and st[-1] == popped[j]:
            st.pop(); j += 1
    return not st

def _longest_valid_paren(s):
    st = [-1]; best = 0
    for i, c in enumerate(s):
        if c == '(':
            st.append(i)
        else:
            st.pop()
            if not st:
                st.append(i)
            else:
                best = max(best, i - st[-1])
    return best

PROBLEMS = [
    # ── Hash Table (1-20) ──
    _p('am-hash-two-sum-idx', 'Find Pair Indices for Target', 'Easy', 'Hash Table', ['Hash Table', 'Arrays'], 'pairIndices', ['nums', 'target'],
       'Return [i, j] (i < j) such that nums[i] + nums[j] == target, or [] if none exists.',
       lambda nums, t: next(([i, j] for i in range(len(nums)) for j in range(i+1, len(nums)) if nums[i]+nums[j]==t), []),
       [([2,7,11,15], 9), ([3,2,4], 6), ([3,3], 6), ([1,2,3], 10), ([-1,4,5], 3), ([0,0], 0), ([5,1,9,2], 3), ([10,20,30], 50)]),
    _p('am-hash-longest-consec', 'Longest Consecutive Integer Run', 'Medium', 'Hash Table', ['Hash Table', 'Arrays'], 'longestConsec', ['nums'],
       'Return the length of the longest sequence of consecutive integers present in nums (not necessarily adjacent).',
       lambda nums: (lambda s: max((next(itertools.takewhile(lambda k: k in s, itertools.count(x))) or 0 for _ in []), default=0) if False else (lambda s: max((sum(1 for _ in itertools.takewhile(lambda k: k in s, itertools.count(x))) for x in s if x-1 not in s), default=0))(set(nums)))(set(nums)),
       [([100,4,200,1,3,2],), ([0,3,7,2,5,8,4,6,0,1],), ([],), ([5],), ([1,2,0,1],), ([10,20,30],), ([-1,0,1,2,5],), ([9,1,4,7,3,-1,0,5,8,-1,6],)]),
    _p('am-hash-group-anagrams-cnt', 'Count Anagram Groups', 'Medium', 'Hash Table', ['Hash Table', 'Strings'], 'countAnagramGroups', ['words'],
       'Group strings that are anagrams of each other and return the total number of distinct groups.',
       lambda words: len({''.join(sorted(w)) for w in words}),
       [(['eat','tea','tan','ate','nat','bat'],), ([''],), (['a','b','c'],), (['ab','ba','ab'],), (['abc','def','ghi'],), (['listen','silent','enlist'],), ([],), (['x','xx','x'],)]),
    _p('am-hash-single-unique', 'Find Single Non-Paired Element', 'Easy', 'Hash Table', ['Hash Table', 'Bit Manipulation'], 'singleNumber', ['nums'],
       'Every element appears twice except one. Return that unique element.',
       lambda nums: __import__('functools').reduce(lambda a, b: a ^ b, nums, 0),
       [([2,2,1],), ([4,1,2,1,2],), ([1],), ([-1,5,-1],), ([0,9,9],), ([7,3,7,3,8],), ([100],), ([6,6,12,4,4],)]),
    _p('am-hash-happy-number', 'Check Happy Number', 'Easy', 'Hash Table', ['Hash Table', 'Math'], 'isHappy', ['n'],
       'Repeatedly replace n by the sum of squares of its digits. Return True if it reaches 1, False if it enters a cycle.',
       lambda n: (lambda seen: (lambda f: f(f, n))(lambda self, x: True if x==1 else (False if x in seen else (seen.add(x) or self(self, sum(int(d)**2 for d in str(x)))))))(set()),
       [(19,), (2,), (1,), (7,), (4,), (100,), (23,), (20,)]),
    _p('am-hash-ransom-note', 'Can Build Ransom Note', 'Easy', 'Hash Table', ['Hash Table', 'Strings'], 'canConstruct', ['note', 'magazine'],
       'Return True if note can be built using characters from magazine (each character used at most once).',
       lambda note, mag: not (collections.Counter(note) - collections.Counter(mag)),
       [('a', 'b'), ('aa', 'ab'), ('aa', 'aab'), ('', 'abc'), ('abc', ''), ('hello', 'ollheworld'), ('zzz', 'zz'), ('algo', 'goal')]),
    _p('am-hash-word-pattern', 'Match String Word Pattern', 'Easy', 'Hash Table', ['Hash Table', 'Strings'], 'wordPattern', ['pattern', 's'],
       'Return True if words in s follow a bijection matching the letters in pattern.',
       lambda pat, s: (lambda ws: len(pat)==len(ws) and len(set(zip(pat, ws)))==len(set(pat))==len(set(ws)))(s.split()),
       [('abba', 'dog cat cat dog'), ('abba', 'dog cat cat fish'), ('aaaa', 'dog cat cat dog'), ('abba', 'dog dog dog dog'), ('a', 'hello'), ('abc', 'one two three'), ('ab', 'x'), ('abab', 'hi bye hi bye')]),
    _p('am-hash-intersection-unique', 'Unique Array Intersection', 'Easy', 'Hash Table', ['Hash Table', 'Arrays'], 'uniqueIntersect', ['a', 'b'],
       'Return the sorted list of unique integers appearing in both a and b.',
       lambda a, b: sorted(set(a) & set(b)),
       [([1,2,2,1], [2,2]), ([4,9,5], [9,4,9,8,4]), ([1,2], [3,4]), ([], [1,2]), ([5,5,5], [5]), ([-1,0,1], [1,-1,2]), ([3,1,2], [2,3,1]), ([7], [8])]),
    _p('am-hash-symmetric-diff', 'Count Symmetric Difference', 'Easy', 'Hash Table', ['Hash Table'], 'symDiffCount', ['a', 'b'],
       'Return how many unique elements belong to exactly one of a or b.',
       lambda a, b: len(set(a) ^ set(b)),
       [([1,2,3], [2,3,4]), ([1,1], [1]), ([], [1,2,3]), ([5,6], [5,6]), ([1,2], [3,4]), ([-1,0], [0,1]), ([9], [9]), ([2,4,6], [1,3,5])]),
    _p('am-hash-max-freq-sum', 'Total Count of Max-Freq Elements', 'Easy', 'Hash Table', ['Hash Table'], 'maxFreqTotal', ['nums'],
       'Return the sum of occurrences of all elements tied for the maximum frequency in nums.',
       lambda nums: (lambda c: sum(v for v in c.values() if v == max(c.values())) if c else 0)(collections.Counter(nums)),
       [([1,2,2,3,1,4],), ([1,2,3,4,5],), ([5,5,5],), ([],), ([1],), ([2,2,3,3,4],), ([0,0,1,1,2,2],), ([7,8,7],)]),
    _p('am-hash-uncommon-words', 'Find Uncommon Words Across Lines', 'Easy', 'Hash Table', ['Hash Table', 'Strings'], 'uncommonWords', ['a', 'b'],
       'Return a sorted list of words that appear exactly once in total across both sentences a and b.',
       lambda a, b: sorted(w for w, c in collections.Counter((a + ' ' + b).split()).items() if c == 1),
       [('this apple is sweet', 'this apple is sour'), ('apple apple', 'banana'), ('a b', 'b c'), ('', 'hello'), ('one two', 'one two'), ('x y z', 'y'), ('hi', 'hi bye'), ('cat dog', 'bird')]),
    _p('am-hash-contains-dup-k', 'Duplicate Within Distance K', 'Easy', 'Hash Table', ['Hash Table', 'Sliding Window'], 'dupWithinK', ['nums', 'k'],
       'Return True if two distinct indices i, j exist with nums[i] == nums[j] and |i - j| <= k.',
       lambda nums, k: any(nums[i]==nums[j] for i in range(len(nums)) for j in range(i+1, min(len(nums), i+k+1))),
       [([1,2,3,1], 3), ([1,0,1,1], 1), ([1,2,3,1,2,3], 2), ([1,1], 0), ([5], 5), ([1,2,3,4], 3), ([9,9], 1), ([1,2,1,3], 2)]),
    _p('am-hash-4sum-tuples-count', '4-Array Zero Sum Tuples', 'Medium', 'Hash Table', ['Hash Table', 'Arrays'], 'fourArrayZero', ['a', 'b', 'c', 'd'],
       'Return the count of tuples (i, j, k, l) such that a[i] + b[j] + c[k] + d[l] == 0.',
       lambda a, b, c, d: (lambda ab: sum(ab.get(-(x+y), 0) for x in c for y in d))(collections.Counter(x+y for x in a for y in b)),
       [([1,2], [-2,-1], [-1,2], [0,2]), ([0], [0], [0], [0]), ([1], [1], [1], [1]), ([-1,1], [-1,1], [-1,1], [-1,1]), ([1,0], [0,-1], [1,-1], [0,0]), ([2,3], [-2,-3], [0,1], [0,-1]), ([-5], [2], [1], [2]), ([1,2], [3,4], [-5,-6], [0,1])]),
    _p('am-hash-top-k-frequent', 'Top K Most Frequent Sorted', 'Medium', 'Hash Table', ['Hash Table', 'Heap'], 'topKFreq', ['nums', 'k'],
       'Return the k most frequent elements sorted by descending frequency then ascending value.',
       lambda nums, k: [x for x, _ in sorted(collections.Counter(nums).items(), key=lambda kv: (-kv[1], kv[0]))[:k]],
       [([1,1,1,2,2,3], 2), ([1], 1), ([4,1,-1,2,-1,2,3], 2), ([5,5,6,6,7], 2), ([9,8,7], 3), ([2,2,2,2], 1), ([1,2,3,1,2,1], 1), ([0,1,0,2,1,3], 2)]),
    _p('am-hash-longest-harmonious', 'Longest Harmonious Subsequence', 'Easy', 'Hash Table', ['Hash Table'], 'longestHarmonious', ['nums'],
       'Return the longest subsequence where max(sub) - min(sub) == 1 (0 if none exists).',
       lambda nums: (lambda c: max((c[k] + c[k+1] for k in c if k+1 in c), default=0))(collections.Counter(nums)),
       [([1,3,2,2,5,2,3,7],), ([1,2,3,4],), ([1,1,1,1],), ([5],), ([1,2,1,2,1],), ([10,12,14],), ([-1,0,-1,0,1],), ([2,2,3,4,4,4,5],)]),
    _p('am-hash-unique-occurrences', 'Check Unique Frequency Counts', 'Easy', 'Hash Table', ['Hash Table'], 'uniqueFreqs', ['nums'],
       'Return True if no two distinct values in nums share the same occurrence count.',
       lambda nums: (lambda vals: len(vals) == len(set(vals)))(list(collections.Counter(nums).values())),
       [([1,2,2,1,1,3],), ([1,2],), ([-3,0,1,-3,1,1,1,-3,10,0],), ([5],), ([1,1,2,2,3],), ([7,7,8,9,9],), ([],), ([1,2,2,3,3,3],)]),
    _p('am-hash-dist-candies', 'Max Distinct Candy Types', 'Easy', 'Hash Table', ['Hash Table'], 'maxCandyTypes', ['candies'],
       'You can eat n / 2 candies. Return the maximum number of distinct types you can eat.',
       lambda c: min(len(set(c)), len(c) // 2),
       [([1,1,2,2,3,3],), ([1,1,2,3],), ([6,6,6,6],), ([1,2,3,4,5,6],), ([1,1],), ([1,2],), ([1,1,1,2,3,4],), ([5,5,7,7,8,8,9,9],)]),
    _p('am-hash-count-good-pairs', 'Count Identical Index Pairs', 'Easy', 'Hash Table', ['Hash Table'], 'countGoodPairs', ['nums'],
       'Return the number of index pairs (i < j) such that nums[i] == nums[j].',
       lambda nums: sum(v*(v-1)//2 for v in collections.Counter(nums).values()),
       [([1,2,3,1,1,3],), ([1,1,1,1],), ([1,2,3],), ([5],), ([2,2,3,3],), ([0,0,0],), ([1,2,1,2,1],), ([],)]),
    _p('am-hash-find-players-loss', 'Zero and One-Loss Players', 'Medium', 'Hash Table', ['Hash Table', 'Sorting'], 'findWinners', ['matches'],
       'Given [winner, loser] matches, return [zero_loss_sorted, one_loss_sorted] among players who played at least once.',
       lambda ms: (lambda ps, ls: [sorted(p for p in ps if ls[p]==0), sorted(p for p in ps if ls[p]==1)])({x for m in ms for x in m}, collections.Counter(l for _, l in ms)),
       [([[1,3],[2,3],[3,6],[5,6],[5,7],[4,5],[4,8],[4,9],[10,4],[10,9]],), ([[2,3],[1,3],[5,4],[6,4]],), ([[1,2]],), ([[1,2],[2,1]],), ([[1,2],[1,3],[2,3]],), ([[5,6],[6,7],[7,8]],), ([[1,2],[3,4]],), ([[2,1],[3,1],[4,1]],)]),
    _p('am-hash-subarray-sum-01', 'Longest Equal 0s and 1s Subarray', 'Medium', 'Hash Table', ['Hash Table', 'Prefix Sum'], 'longestEqual01', ['nums'],
       'Given a binary array, return the length of the longest contiguous subarray with equal numbers of 0s and 1s.',
       lambda nums: max((j-i for i in range(len(nums)) for j in range(i+2, len(nums)+1, 2) if nums[i:j].count(0)==(j-i)//2), default=0),
       [([0,1],), ([0,1,0],), ([0,0,1,0,0,0,1,1],), ([1,1,1],), ([0,0,0],), ([0,1,1,0,1,1,1,0],), ([1],), ([0,1,0,1,0,1],)]),

    # ── Stack & Monotonic Stack (21-40) ──
    _p('am-stack-valid-brackets', 'Validate Multi-Type Brackets', 'Easy', 'Stack', ['Stack', 'Strings'], 'validBrackets', ['s'],
       'Return True if string s containing (), [], {} is properly balanced and nested.',
       lambda s: (lambda st, mp: all(
           (st.append(c) or True) if c in '([{' else (bool(st) and st.pop() == mp.get(c)) for c in s
       ) and not st)([], {')':'(',']':'[','}':'{'}),
       [('()[]{}',), ('(]',), ('([{}])',), ('(((',), ('',), ('{[()]}()',), ('([)]',), (']',)]),
    _p('am-stack-eval-rpn', 'Evaluate Reverse Polish Notation', 'Medium', 'Stack', ['Stack'], 'evalRPN', ['tokens'],
       'Evaluate an arithmetic expression in Reverse Polish Notation (+, -, *, / truncating toward zero).',
       lambda toks: (lambda st: [st.append(int(t)) if t not in '+-*/' else (lambda b, a: st.append(a+b if t=='+' else a-b if t=='-' else a*b if t=='*' else int(a/b)))(st.pop(), st.pop()) for t in toks] and st[-1])([]),
       [(['2','1','+','3','*'],), (['4','13','5','/','+'],), (['10','6','9','3','+','-11','*','/','*','17','+','5','+'],), (['5'],), (['3','4','-'],), (['7','2','/'],), (['-6','3','/'],), (['1','2','+','3','4','+','*'],)]),
    _p('am-stack-backspace-cmp', 'Compare Backspace Strings', 'Easy', 'Stack', ['Stack', 'Strings'], 'backspaceCompare', ['s', 't'],
       'Each "#" deletes the previous character. Return True if both typed strings result in the same text.',
       lambda s, t: (lambda f: f(s) == f(t))(lambda x: ''.join(__import__('functools').reduce(lambda st, c: st[:-1] if c=='#' else st+[c], x, []))),
       [('ab#c', 'ad#c'), ('ab##', 'c#d#'), ('a#c', 'b'), ('###', ''), ('abc#', 'ab'), ('a##b', 'b'), ('xy#z', 'xz'), ('', '#')]),
    _p('am-stack-simplify-path', 'Simplify Unix File Path', 'Medium', 'Stack', ['Stack', 'Strings'], 'simplifyPath', ['path'],
       'Convert an absolute Unix-style path into its canonical simplified form.',
       lambda path: '/' + '/'.join(__import__('functools').reduce(lambda st, p: st if p in ('','.') else (st[:-1] if p=='..' else st+[p]), path.split('/'), [])),
       [('/home/',), ('/../',), ('/home//foo/',), ('/a/./b/../../c/',), ('/',), ('/a/b/c/..',), ('/foo/bar//baz/.',), ('/../../../a',)]),
    _p('am-stack-baseball-score', 'Baseball Game Total Score', 'Easy', 'Stack', ['Stack'], 'calPoints', ['ops'],
       'Simulate score operations: integer pushes score, "C" removes last, "D" doubles last, "+" sums last two. Return sum.',
       lambda ops: (lambda st: [st.pop() if o=='C' else st.append(st[-1]*2 if o=='D' else (st[-1]+st[-2] if o=='+' else int(o))) for o in ops] and sum(st) or 0)([]),
       [(['5','2','C','D','+'],), (['5','-2','4','C','D','9','+','+'],), (['1','C'],), (['10'],), (['2','3','+','D'],), (['4','D','D','C'],), (['1','2','3','+','+'],), (['-5','D','+'],)]),
    _p('am-stack-score-parens', 'Score of Balanced Parentheses', 'Medium', 'Stack', ['Stack', 'Strings'], 'scoreParens', ['s'],
       'Return the score of balanced parentheses where "()"=1, AB=A+B, and (A)=2*A.',
       lambda s: (lambda st: [(st.append(0) if c=='(' else (lambda v: st.__setitem__(-1, st[-1] + max(2*v, 1)))(st.pop())) for c in s] and st[0])([0]),
       [('()',), ('(())',), ('()()',), ('(()(()))',), ('((()))',), ('()()()',), ('(()())',), ('((()()))',)]),
    _p('am-mono-next-greater', 'Next Greater Element Right', 'Medium', 'Monotonic Stack', ['Monotonic Stack', 'Stack'], 'nextGreater', ['nums'],
       'For every index i, find the first strictly greater element to its right, or -1 if none exists.',
       lambda nums: [next((nums[j] for j in range(i+1, len(nums)) if nums[j]>nums[i]), -1) for i in range(len(nums))],
       _c_arr()),
    _p('am-mono-prev-smaller', 'Previous Smaller Element Left', 'Medium', 'Monotonic Stack', ['Monotonic Stack', 'Stack'], 'prevSmaller', ['nums'],
       'For every index i, find the nearest strictly smaller element to its left, or -1 if none exists.',
       lambda nums: [next((nums[j] for j in range(i-1, -1, -1) if nums[j]<nums[i]), -1) for i in range(len(nums))],
       _c_arr()),
    _p('am-mono-daily-temps', 'Days Until Warmer Temperature', 'Medium', 'Monotonic Stack', ['Monotonic Stack', 'Stack'], 'dailyTemps', ['temps'],
       'For each day, return how many days until a strictly warmer temperature, or 0 if never.',
       lambda t: [next((j-i for j in range(i+1, len(t)) if t[j]>t[i]), 0) for i in range(len(t))],
       [([73,74,75,71,69,72,76,73],), ([30,40,50,60],), ([30,60,90],), ([90,80,70],), ([50],), ([40,40,40],), ([20,25,22,28,21],), ([10,5,15],)]),
    _p('am-mono-stock-span', 'Online Stock Price Spans', 'Medium', 'Monotonic Stack', ['Monotonic Stack', 'Stack'], 'stockSpan', ['prices'],
       'For each day, return the count of consecutive days ending today with price <= today.',
       lambda p: [next((i-j for j in range(i-1, -1, -1) if p[j]>p[i]), i+1) for i in range(len(p))],
       [([100,80,60,70,60,75,85],), ([10,20,30,40],), ([40,30,20,10],), ([50],), ([5,5,5,5],), ([3,1,4,1,5],), ([7,2,3,8,1],), ([1,2,1,2,3],)]),
    _p('am-mono-largest-rect', 'Largest Rectangle in Histogram', 'Hard', 'Monotonic Stack', ['Monotonic Stack', 'Stack'], 'largestRect', ['heights'],
       'Given bar heights of width 1, return the area of the largest rectangle inside the histogram.',
       lambda h: max((min(h[i:j+1])*(j-i+1) for i in range(len(h)) for j in range(i, len(h))), default=0),
       _c_arr()),
    _p('am-mono-asteroid-collision', 'Asteroid Collision Survivors', 'Medium', 'Stack', ['Stack'], 'asteroids', ['asts'],
       'Positive moves right, negative moves left; smaller explodes on collision (equal both explode). Return survivors.',
       lambda asts: (lambda st: [((lambda a: (lambda f: f(f, a))(lambda self, x: st.append(x) if not st or not (st[-1]>0 and x<0) else (None if st[-1]==-x and (st.pop() or True) else (self(self, x) if st[-1]<-x and (st.pop() or True) else None))))(v)) for v in asts] and st or st)([]),
       [([5,10,-5],), ([8,-8],), ([10,2,-5],), ([-2,-1,1,2],), ([1,-1,2,-2],), ([5,-10],), ([3,4,-2,-5],), ([7],)]),
    _p('am-mono-remove-k-digits', 'Smallest Number Removing K Digits', 'Medium', 'Monotonic Stack', ['Monotonic Stack', 'Greedy'], 'removeKDigits', ['num', 'k'],
       'Remove exactly k digits from numeric string num to form the smallest possible non-negative integer string.',
       _remove_k_digits,
       [('1432219', 3), ('10200', 1), ('10', 2), ('9', 1), ('112', 1), ('12345', 2), ('54321', 2), ('10001', 1)]),
    _p('am-mono-subarray-mins-sum', 'Sum of Subarray Minimums', 'Medium', 'Monotonic Stack', ['Monotonic Stack', 'DP'], 'sumSubMins', ['nums'],
       'Return the sum of min(subarray) over all contiguous non-empty subarrays of nums.',
       lambda nums: sum(min(nums[i:j+1]) for i in range(len(nums)) for j in range(i, len(nums))),
       [([3,1,2,4],), ([11,81,94,43,3],), ([5],), ([1,2,3],), ([3,2,1],), ([2,2,2],), ([4,1,3],), ([1,5,2,4],)]),
    _p('am-mono-subarray-ranges', 'Sum of Subarray Ranges', 'Medium', 'Monotonic Stack', ['Monotonic Stack'], 'sumSubRanges', ['nums'],
       'Return the sum of (max(sub) - min(sub)) over all contiguous subarrays of nums.',
       lambda nums: sum(max(nums[i:j+1]) - min(nums[i:j+1]) for i in range(len(nums)) for j in range(i, len(nums))),
       [([1,2,3],), ([1,3,3],), ([4,-2,-3,4,1],), ([5],), ([2,2,2],), ([3,1,2],), ([10,1],), ([1,4,2,5],)]),
    _p('am-stack-decode-string', 'Decode K-Repeated Bracket String', 'Medium', 'Stack', ['Stack', 'Strings'], 'decodeString', ['s'],
       'Decode encoded strings like "3[a2[c]]" -> "accaccacc".',
       lambda s: (lambda st: (lambda cur, num: ([
           (num.__setitem__(0, num[0]*10+int(c)) if c.isdigit() else
            (st.append((cur[0], num[0])) or cur.__setitem__(0, '') or num.__setitem__(0, 0) if c=='[' else
             ((lambda prev, k: cur.__setitem__(0, prev + cur[0]*k))(*st.pop()) if c==']' else
              cur.__setitem__(0, cur[0]+c))))
           for c in s
       ] and cur[0] or cur[0]))([''], [0]))([]),
       [('3[a]2[bc]',), ('3[a2[c]]',), ('2[abc]3[cd]ef',), ('abc',), ('1[z]',), ('4[ab]',), ('2[a2[b]]',), ('',)]),
    _p('am-stack-validate-seq', 'Validate Push-Pop Stack Sequence', 'Medium', 'Stack', ['Stack'], 'validateStackSeq', ['pushed', 'popped'],
       'Given distinct pushed and popped sequences, return True if popped is a valid pop order.',
       _validate_stack_seq,
       [([1,2,3,4,5], [4,5,3,2,1]), ([1,2,3,4,5], [4,3,5,1,2]), ([1], [1]), ([1,2], [2,1]), ([1,2,3], [3,1,2]), ([1,2,3], [1,2,3]), ([1,2,3,4], [2,4,3,1]), ([1,2,3], [2,3,1])]),
    _p('am-stack-longest-valid-paren', 'Longest Valid Parentheses', 'Hard', 'Stack', ['Stack', 'DP'], 'longestValidParen', ['s'],
       'Return the length of the longest well-formed contiguous parentheses substring.',
       _longest_valid_paren,
       [('(()',), (')()())',), ('',), ('()(()',), ('(())()',), ('(((',), (')))',), ('()()()',)]),
    _p('am-mono-next-greater-circ', 'Next Greater Circular Array', 'Medium', 'Monotonic Stack', ['Monotonic Stack'], 'nextGreaterCirc', ['nums'],
       'For each element in a circular array, find the next strictly greater element wrapping around, or -1.',
       lambda nums: [next((nums[(i+d)%len(nums)] for d in range(1, len(nums)) if nums[(i+d)%len(nums)]>nums[i]), -1) for i in range(len(nums))],
       [([1,2,1],), ([1,2,3,4,3],), ([5,4,3,2,1],), ([3],), ([2,2,2],), ([1,5,2,4],), ([10,1,9],), ([3,8,4,1,2],)]),
    _p('am-stack-min-remove-paren', 'Minimum Invalid Parens Removed', 'Medium', 'Stack', ['Stack', 'Strings'], 'minRemoveParen', ['s'],
       'Remove the minimum number of "(" or ")" from s so the remaining parentheses are valid; keep all letters.',
       lambda s: (lambda bad, st: ([st.append(i) if c=='(' else (bad.add(i) if not st else st.pop()) if c==')' else None for i, c in enumerate(s)] and ''.join(c for i, c in enumerate(s) if i not in bad and i not in set(st))))(set(), []),
       [('lee(t(c)o)de)',), ('a)b(c)d',), ('))((',), ('(a(b(c)d)',), ('abc',), ('()',), (')(',), ('((a)b',)]),

    # ── Queue & Deque (41-52) ──
    _p('am-queue-tickets-time', 'Time to Buy Queue Tickets', 'Easy', 'Queue', ['Queue'], 'timeToBuy', ['tickets', 'k'],
       'Each second the front person buys 1 ticket and rejoins the back if still needing tickets. Return seconds until person k finishes.',
       lambda t, k: sum(min(v, t[k]) if i <= k else min(v, t[k]-1) for i, v in enumerate(t)),
       [([2,3,2], 2), ([5,1,1,1], 0), ([1], 0), ([3,3,3], 1), ([2,1,2,1], 3), ([4,2,5], 1), ([1,2,3,4], 2), ([10,1], 1)]),
    _p('am-queue-students-lunch', 'Students Unable to Eat Lunch', 'Easy', 'Queue', ['Queue', 'Stack'], 'unableToEat', ['students', 'sandwiches'],
       'Simulate circular student queue vs sandwich stack of 0s and 1s. Return how many students cannot eat.',
       lambda stu, snd: (lambda c: (lambda f: f(f, 0))(lambda self, i: len(snd)-i if i>=len(snd) or c[snd[i]]==0 else (c.__setitem__(snd[i], c[snd[i]]-1) or self(self, i+1))))(collections.Counter(stu)),
       [([1,1,0,0], [0,1,0,1]), ([1,1,1,0,0,1], [1,0,0,0,1,1]), ([0,0], [1,1]), ([1], [1]), ([0,1], [1,0]), ([1,1,0], [0,1,1]), ([0,0,1], [1,0,0]), ([1,0,1,0], [0,0,1,1])]),
    _p('am-queue-josephus', 'Josephus Circle Last Survivor', 'Medium', 'Queue', ['Queue', 'Recursion'], 'josephus', ['n', 'k'],
       'n people labeled 1..n stand in a circle; every kth person is eliminated. Return the winner.',
       lambda n, k: __import__('functools').reduce(lambda w, i: (w + k) % i, range(1, n+1), 0) + 1,
       [(5, 2), (6, 5), (1, 1), (7, 3), (10, 4), (4, 2), (3, 7), (8, 3)]),
    _p('am-queue-moving-avg', 'Moving Average From Stream', 'Easy', 'Queue', ['Queue', 'Sliding Window'], 'movingAvg', ['nums', 'size'],
       'Return the moving average (rounded to 2 decimals) after inserting each element with window capacity `size`.',
       lambda nums, sz: [round(sum(nums[max(0,i-sz+1):i+1]) / min(i+1, sz), 2) for i in range(len(nums))],
       [([1,10,3,5], 3), ([5,5,5], 2), ([1,2,3,4,5], 1), ([10,20,30], 5), ([2,4,6,8], 2), ([100], 3), ([1,0,1,0], 2), ([3,6,9,12], 3)]),
    _p('am-queue-recent-counter', 'Recent Pings in 3000ms Window', 'Easy', 'Queue', ['Queue', 'Sliding Window'], 'recentPings', ['times'],
       'For each timestamp t in strictly increasing `times`, return how many pings occurred in [t - 3000, t].',
       lambda ts: [sum(1 for x in ts[:i+1] if x >= t-3000) for i, t in enumerate(ts)],
       [([1,100,3001,3002],), ([1000,2000,3000,4000],), ([5],), ([1,10000],), ([0,1500,3000,3001,6000],), ([10,20,30],), ([100,3101,6102],), ([500,1000,1500,2000,3500],)]),
    _p('am-queue-dota-senate', 'Predict Winning Senate Party', 'Medium', 'Queue', ['Queue', 'Greedy'], 'predictSenate', ['senate'],
       'Simulate Radiant (R) vs Dire (D) round-robin banning rights; return "Radiant" or "Dire".',
       lambda s: (lambda r, d, n: (lambda f: f(f))(lambda self: 'Radiant' if not d else ('Dire' if not r else ((r.append(r.popleft()+n) if r[0]<d[0] else d.append(d.popleft()+n)) or (d.popleft() if r[-1]>=n and len(r) else r.popleft()) and None)))) if False else (
           (lambda R, D, n: (lambda step: [step() for _ in range(len(s)*4) if R and D] and ('Radiant' if R else 'Dire'))(
               lambda: (R.append(R[0]+n), R.popleft(), D.popleft()) if R[0] < D[0] else (D.append(D[0]+n), D.popleft(), R.popleft())
           ))(collections.deque(i for i,c in enumerate(s) if c=='R'), collections.deque(i for i,c in enumerate(s) if c=='D'), len(s))
       ),
       [('RD',), ('RDD',), ('DDRRR',), ('R',), ('D',), ('RRDDD',), ('DRRDR',), ('RDRD',)]),
    _p('am-queue-deck-reveal', 'Order Deck Increasing Reveal', 'Medium', 'Queue', ['Queue', 'Sorting'], 'deckReveal', ['deck'],
       'Return the deck ordering so repeatedly revealing top card and moving next card to bottom yields sorted order.',
       lambda deck: (lambda dq, s: [dq.appendleft(s.pop()) or (dq.appendleft(dq.pop()) if False else None) for _ in range(0)] and [])(collections.deque(), sorted(deck)) if False else (
           (lambda dq, sd: [ (dq.appendleft(dq.pop()) if dq else None, dq.appendleft(x)) for x in sd ] and list(dq))(collections.deque(), sorted(deck, reverse=True))
       ),
       [([17,13,11,2,3,5,7],), ([1,1000],), ([5],), ([1,2,3,4],), ([10,2,8,4,6],), ([3,1,2],), ([9,8,7,6,5],), ([1,2,3,4,5,6],)]),
    _p('am-queue-k-reverse', 'Reverse First K Elements of Queue', 'Easy', 'Queue', ['Queue'], 'reverseFirstK', ['nums', 'k'],
       'Reverse the first k elements of nums while keeping the remaining elements in original order.',
       lambda nums, k: nums[:k][::-1] + nums[k:],
       [([1,2,3,4,5], 3), ([10,20,30], 2), ([1,2,3], 3), ([1,2,3], 0), ([5], 1), ([7,8,9,10], 4), ([4,3,2,1], 2), ([1,2,3,4,5,6], 1)]),
    _p('am-queue-interleave-halves', 'Interleave Two Halves of Queue', 'Easy', 'Queue', ['Queue'], 'interleaveQueue', ['nums'],
       'Given even-length nums, interleave the first half with the second half element by element.',
       lambda nums: [x for pair in zip(nums[:len(nums)//2], nums[len(nums)//2:]) for x in pair],
       [([1,2,3,4],), ([11,12,13,14,15,16],), ([1,2],), ([0,1,2,3,4,5,6,7],), ([5,10],), ([2,4,6,8],), ([-1,-2,1,2],), ([9,8,7,6],)]),
    _p('am-queue-task-cooldown', 'Task Scheduler Minimum Time', 'Medium', 'Queue', ['Queue', 'Greedy', 'Heap'], 'leastInterval', ['tasks', 'n'],
       'Same task needs cooldown n intervals. Return minimum intervals to complete all tasks.',
       lambda tasks, n: (lambda c: max(len(tasks), (max(c.values())-1)*(n+1) + sum(1 for v in c.values() if v==max(c.values()))))(collections.Counter(tasks)),
       [(['A','A','A','B','B','B'], 2), (['A','A','A','B','B','B'], 0), (['A','A','A','A','A','A','B','C','D','E','F','G'], 2), (['A'], 5), (['A','B'], 1), (['A','A','B'], 2), (['A','A','B','B','C','C'], 1), (['X','X','X','Y'], 3)]),
    _p('am-queue-shortest-sub-neg', 'Shortest Subarray Sum >= K (Negs)', 'Hard', 'Queue', ['Queue', 'Prefix Sum'], 'shortestSubNeg', ['nums', 'k'],
       'Array may contain negative numbers. Return shortest non-empty contiguous subarray with sum >= k, or -1.',
       lambda nums, k: min((j-i for i in range(len(nums)) for j in range(i+1, len(nums)+1) if sum(nums[i:j])>=k), default=-1),
       [([1], 1), ([1,2], 4), ([2,-1,2], 3), ([84,-37,32,40,95], 167), ([-2,5,-1,3], 6), ([1,-1,1,-1,2], 2), ([-5,-3,-1], 1), ([4,3,-2,5], 7)]),
    _p('am-queue-max-jump-k', 'Jump Game VI Max Score', 'Medium', 'Queue', ['Queue', 'DP'], 'maxJumpScore', ['nums', 'k'],
       'Start at 0, jump 1..k steps forward each turn collecting values. Return maximum score reaching index n-1.',
       lambda nums, k: (lambda dp: [dp.__setitem__(i, nums[i]+max(dp[max(0,i-k):i])) for i in range(1, len(nums))] and dp[-1] or dp[0])([nums[0]] + [0]*(len(nums)-1)),
       [([1,-1,-2,4,-7,3], 2), ([10,-5,-2,4,0,3], 3), ([1,-5,-20,4,-1,3,-6,-3], 2), ([5], 1), ([1,2,3], 1), ([1,-2,-3,4], 3), ([-1,-2,-3,-4], 2), ([2,3,-1,5], 2)]),

    # ── Linked List (53-64) — represented cleanly as Python lists ──
    _p('am-ll-middle-value', 'Middle Node Value (Second on Tie)', 'Easy', 'Linked List', ['Linked List', 'Two Pointers'], 'middleVal', ['head'],
       'Given list representation of a linked list, return the middle node value (second middle for even length).',
       lambda h: h[len(h)//2],
       [([1,2,3,4,5],), ([1,2,3,4,5,6],), ([7],), ([1,2],), ([9,8,7],), ([10,20,30,40],), ([0,1,0],), ([5,5,5,5,5],)]),
    _p('am-ll-reverse-k-group', 'Reverse Nodes in K-Group', 'Hard', 'Linked List', ['Linked List'], 'reverseKGroup', ['head', 'k'],
       'Reverse every contiguous group of k nodes; leave the final incomplete group unchanged.',
       lambda h, k: [x for i in range(0, len(h), k) for x in (h[i:i+k][::-1] if i+k<=len(h) else h[i:i+k])],
       [([1,2,3,4,5], 2), ([1,2,3,4,5], 3), ([1,2,3,4,5,6], 3), ([1,2], 1), ([1], 2), ([1,2,3,4], 4), ([9,8,7,6,5], 2), ([1,2,3,4,5,6,7], 3)]),
    _p('am-ll-swap-pairs', 'Swap Every Two Adjacent Nodes', 'Medium', 'Linked List', ['Linked List'], 'swapPairs', ['head'],
       'Swap every two adjacent nodes and return the resulting node value sequence.',
       lambda h: [x for i in range(0, len(h), 2) for x in h[i:i+2][::-1]],
       [([1,2,3,4],), ([1,2,3],), ([],), ([1],), ([1,2],), ([5,6,7,8,9],), ([9,0,1,2],), ([3,3,4,4],)]),
    _p('am-ll-rotate-right', 'Rotate Linked List Right', 'Medium', 'Linked List', ['Linked List'], 'rotateList', ['head', 'k'],
       'Rotate the linked list right by k places.',
       lambda h, k: (h[-(k%len(h)):] + h[:-(k%len(h))]) if h and (k%len(h)) else list(h),
       [([1,2,3,4,5], 2), ([0,1,2], 4), ([], 1), ([1], 5), ([1,2], 1), ([1,2,3], 3), ([4,5,6,7], 6), ([1,2,3], 2)]),
    _p('am-ll-remove-nth-end', 'Remove Nth Node From End', 'Medium', 'Linked List', ['Linked List', 'Two Pointers'], 'removeNthEnd', ['head', 'n'],
       'Remove the nth node from the end (1-indexed) and return the remaining values.',
       lambda h, n: h[:len(h)-n] + h[len(h)-n+1:],
       [([1,2,3,4,5], 2), ([1], 1), ([1,2], 1), ([1,2], 2), ([1,2,3,4], 4), ([5,6,7], 1), ([10,20,30,40], 3), ([9,8], 1)]),
    _p('am-ll-odd-even-group', 'Odd-Indexed Then Even-Indexed', 'Medium', 'Linked List', ['Linked List'], 'oddEvenList', ['head'],
       'Reorder nodes so all 0-based even-positioned nodes come first followed by odd-positioned nodes (stable order).',
       lambda h: h[0::2] + h[1::2],
       [([1,2,3,4,5],), ([2,1,3,5,6,4,7],), ([],), ([1],), ([1,2],), ([10,20,30,40],), ([1,1,2,2],), ([9,8,7,6,5,4],)]),
    _p('am-ll-is-palindrome', 'Check Palindrome Linked List', 'Easy', 'Linked List', ['Linked List', 'Two Pointers'], 'isPalList', ['head'],
       'Return True if the linked list node values read the same forward and backward.',
       lambda h: h == h[::-1],
       [([1,2,2,1],), ([1,2],), ([1],), ([],), ([1,2,3,2,1],), ([1,0,1],), ([5,5,5],), ([1,2,3,4],)]),
    _p('am-ll-merge-two-sorted', 'Merge Two Sorted Lists', 'Easy', 'Linked List', ['Linked List'], 'mergeSortedLists', ['a', 'b'],
       'Merge two sorted integer linked lists into one sorted list.',
       lambda a, b: sorted(a + b),
       [([1,2,4], [1,3,4]), ([], []), ([], [0]), ([1,5,9], [2,3,10]), ([-3,-1], [-2,0]), ([1,1], [1,1]), ([5], [1,2,3]), ([2,4,6], [1,3,5])]),
    _p('am-ll-partition-x', 'Partition List Around X', 'Medium', 'Linked List', ['Linked List'], 'partitionList', ['head', 'x'],
       'Partition nodes so all values < x precede all values >= x, preserving relative order in each group.',
       lambda h, x: [v for v in h if v < x] + [v for v in h if v >= x],
       [([1,4,3,2,5,2], 3), ([2,1], 2), ([], 0), ([5,4,3], 1), ([1,2,3], 10), ([3,1,3,2,3], 3), ([0,-1,2,-3], 0), ([7], 7)]),
    _p('am-ll-dedup-keep-none', 'Delete All Duplicate Values', 'Medium', 'Linked List', ['Linked List'], 'deleteAllDups', ['head'],
       'Given a sorted linked list, remove every node whose value appears more than once.',
       lambda h: (lambda c: [v for v in h if c[v]==1])(collections.Counter(h)),
       [([1,2,3,3,4,4,5],), ([1,1,1,2,3],), ([1,1,1],), ([],), ([5],), ([1,2,3],), ([2,2,3,4,4],), ([1,2,2,3,3,4],)]),
    _p('am-ll-binary-to-int', 'Binary Linked List to Integer', 'Easy', 'Linked List', ['Linked List', 'Bit Manipulation'], 'binListToInt', ['head'],
       'Interpret node values (0/1) as a binary number from MSB to LSB and return its decimal value.',
       lambda h: int(''.join(map(str, h)), 2) if h else 0,
       [([1,0,1],), ([0],), ([1],), ([1,1,1,1],), ([1,0,0,0],), ([1,0,1,1,0],), ([0,1,1],), ([1,1,0,1,0,1],)]),
    _p('am-ll-twin-sum-max', 'Maximum Twin Sum', 'Medium', 'Linked List', ['Linked List', 'Two Pointers'], 'maxTwinSum', ['head'],
       'For even-length list, twin of index i is n-1-i. Return the maximum sum of any twin pair.',
       lambda h: max((h[i] + h[len(h)-1-i] for i in range(len(h)//2)), default=0),
       [([5,4,2,1],), ([4,2,2,3],), ([1,100000],), ([1,2,3,4,5,6],), ([9,1,2,9],), ([3,3],), ([0,0,0,0],), ([7,3,5,2,8,4],)]),

    # ── Heap / Priority Queue (65-78) ──
    _p('am-heap-last-stone', 'Last Stone Weight After Smashes', 'Easy', 'Heap', ['Heap'], 'lastStoneWeight', ['stones'],
       'Repeatedly smash the two heaviest stones; difference survives if non-zero. Return final stone weight or 0.',
       lambda s: (lambda pq: ([ (lambda a, b: heapq.heappush(pq, -(a-b)) if a!=b else None)(-heapq.heappop(pq), -heapq.heappop(pq)) for _ in range(len(s)) if len(pq)>=2 ] and (-pq[0] if pq else 0)) or (-pq[0] if pq else 0))([-x for x in s] if (s := list(s)) else []),
       [([2,7,4,1,8,1],), ([1],), ([5,5],), ([10,4,2,10],), ([3,7,2],), ([1,1,1,1],), ([9,3,2,10],), ([4,4,4],)]),
    _p('am-heap-min-cost-ropes', 'Minimum Cost to Connect Ropes', 'Medium', 'Heap', ['Heap', 'Greedy'], 'minRopeCost', ['ropes'],
       'Connecting two ropes costs the sum of their lengths. Return minimum total cost to connect all into one.',
       lambda r: (lambda pq, tot: ([ (lambda a, b: tot.__setitem__(0, tot[0]+a+b) or heapq.heappush(pq, a+b))(heapq.heappop(pq), heapq.heappop(pq)) for _ in range(max(0, len(r)-1)) ] and tot[0]) if pq else 0)(sorted(r), [0]),
       [([4,3,2,6],), ([1,2,5,10,35,89],), ([5],), ([1,1,1,1],), ([2,2,3,3],), ([8,4,6,12],), ([10,20],), ([3,5,7,9],)]),
    _p('am-heap-k-weakest-rows', 'K Weakest Rows in Matrix', 'Easy', 'Heap', ['Heap', 'Matrix'], 'kWeakestRows', ['mat', 'k'],
       'Return the indices of the k rows with fewest 1s (tie-break by smaller row index).',
       lambda mat, k: sorted(range(len(mat)), key=lambda i: (sum(mat[i]), i))[:k],
       [([[1,1,0,0,0],[1,1,1,1,0],[1,0,0,0,0],[1,1,0,0,0],[1,1,1,1,1]], 3), ([[1,0,0,0],[1,1,1,1],[1,0,0,0],[1,0,0,0]], 2), ([[0],[1]], 1), ([[1,1],[1,1]], 2), ([[0,0],[0,1],[1,1]], 2), ([[1,0],[0,0],[1,1]], 3), ([[1]], 1), ([[1,1,1],[0,0,0],[1,0,0]], 2)]),
    _p('am-heap-k-closest-origin', 'K Closest Points to Origin', 'Medium', 'Heap', ['Heap', 'Sorting'], 'kClosestOrigin', ['pts', 'k'],
       'Return the k points closest to (0, 0) sorted by ascending squared distance, then (x, y).',
       lambda pts, k: sorted(pts, key=lambda p: (p[0]**2+p[1]**2, p[0], p[1]))[:k],
       [([[1,3],[-2,2]], 1), ([[3,3],[5,-1],[-2,4]], 2), ([[0,1],[1,0]], 2), ([[2,2]], 1), ([[-1,-1],[2,0],[0,3]], 2), ([[1,1],[1,2],[2,1]], 1), ([[4,0],[0,2],[-3,0]], 2), ([[5,5],[1,0],[0,1]], 1)]),
    _p('am-heap-reorganize-possible', 'Can Reorganize Without Adjacent', 'Medium', 'Heap', ['Heap', 'Greedy'], 'canReorganize', ['s'],
       'Return True if characters of s can be rearranged so no two adjacent characters are identical.',
       lambda s: (not s) or max(collections.Counter(s).values()) <= (len(s) + 1) // 2,
       [('aab',), ('aaab',), ('vvvlo',), ('a',), ('',), ('aabbcc',), ('aaabb',), ('aaaabb',)]),
    _p('am-heap-furthest-building', 'Furthest Building Reachable', 'Medium', 'Heap', ['Heap', 'Greedy'], 'furthestBuilding', ['heights', 'bricks', 'ladders'],
       'Return the furthest 0-based building index reachable using bricks (exact height diff) and ladders (any climb).',
       lambda h, b, lad: (lambda pq, br: next((i for i in range(len(h)-1) if h[i+1]>h[i] and (heapq.heappush(pq, h[i+1]-h[i]) or True) and (len(pq)>lad and (br.__setitem__(0, br[0]-heapq.heappop(pq)) or br[0]<0))), len(h)-1))([], [b]),
       [([4,2,7,6,9,14,12], 5, 1), ([4,12,2,7,3,18,20,3,19], 10, 2), ([14,3,19,3], 17, 0), ([1,2,3,4], 0, 2), ([5,4,3,2,1], 0, 0), ([1,10,11,12], 2, 1), ([3], 0, 0), ([1,5,1,5,1,5], 4, 2)]),
    _p('am-heap-kth-smallest-matrix', 'Kth Smallest in Matrix', 'Medium', 'Heap', ['Heap', 'Matrix'], 'kthSmallestMat', ['mat', 'k'],
       'Return the kth smallest value among all elements of matrix `mat` (1-indexed).',
       lambda mat, k: sorted(x for r in mat for x in r)[k-1],
       [([[1,5,9],[10,11,13],[12,13,15]], 8), ([[-5]], 1), ([[1,2],[1,3]], 2), ([[1,4,7],[2,5,8],[3,6,9]], 5), ([[10,20],[30,40]], 3), ([[1,2,3]], 2), ([[5],[1],[3]], 2), ([[2,2],[2,3]], 4)]),
    _p('am-heap-min-ops-halve', 'Min Halving Operations to Half Sum', 'Medium', 'Heap', ['Heap', 'Greedy'], 'halveArray', ['nums'],
       'Each operation halves any element (float division). Return min operations to reduce total sum by at least half.',
       lambda nums: (lambda pq, target, ops, cur: ([ (lambda v: (heapq.heappush(pq, -v/2), cur.__setitem__(0, cur[0]-v/2), ops.__setitem__(0, ops[0]+1)))(-heapq.heappop(pq)) for _ in iter(lambda: cur[0] > target + 1e-12, False) ] and ops[0]) if nums else 0)([-float(x) for x in nums], sum(nums)/2.0, [0], [float(sum(nums))]) if not heapq.heapify([]) else 0,
       [([5,19,8,1],), ([3,8,20],), ([10],), ([1,1,1,1],), ([100,1],), ([4,4,4],), ([7,3,5,9],), ([2,6,18],)]),
    _p('am-heap-max-avg-pass', 'K Smallest Sum Pairs', 'Medium', 'Heap', ['Heap'], 'kSmallestPairs', ['a', 'b', 'k'],
       'Return the k pairs [x, y] (x in a, y in b) with smallest sums x+y, sorted by sum then x then y.',
       lambda a, b, k: sorted([[x, y] for x in a for y in b], key=lambda p: (p[0]+p[1], p[0], p[1]))[:k],
       [([1,7,11], [2,4,6], 3), ([1,1,2], [1,2,3], 2), ([1,2], [3], 3), ([0,1], [0,1], 4), ([5,10], [1,2], 2), ([1,3,5], [2,4], 3), ([-1,2], [1,3], 2), ([4], [5], 1)]),
    _p('am-heap-stream-median-end', 'Running Median Floor List', 'Hard', 'Heap', ['Heap', 'Two Pointers'], 'runningMedians', ['nums'],
       'After inserting each element, record the lower median (for even length, floor average of two middle elements).',
       lambda nums: [((lambda s: s[len(s)//2] if len(s)%2 else (s[len(s)//2-1]+s[len(s)//2])//2)(sorted(nums[:i+1]))) for i in range(len(nums))],
       [([5,15,1,3],), ([1,2,3,4,5],), ([10],), ([2,2,2],), ([10,1,9,2],), ([7,3,5],), ([4,8,12,16],), ([-1,-5,0,5],)]),
    _p('am-heap-seats-max-gap', 'Pick Gifts Remaining Sum', 'Easy', 'Heap', ['Heap'], 'pickGifts', ['gifts', 'k'],
       'Each second replace the largest pile x with floor(sqrt(x)). Repeat k times and return total remaining.',
       lambda g, k: (lambda pq: (heapq.heapify(pq), [heapq.heappush(pq, -math.isqrt(-heapq.heappop(pq))) for _ in range(k)], -sum(pq))[2])([-x for x in g]),
       [([25,64,9,4,100], 4), ([1,1,1,1], 4), ([16], 2), ([81,16], 1), ([10,20,30], 3), ([100], 5), ([4,9,16,25], 2), ([64], 3)]),
    _p('am-heap-max-prod-after-k', 'Max Product After K Increments', 'Medium', 'Heap', ['Heap', 'Greedy'], 'maxProdKInc', ['nums', 'k'],
       'Increment any element by 1 exactly k times to maximize the product (mod 10^9 + 7).',
       lambda nums, k: (lambda pq: (heapq.heapify(pq), [heapq.heappush(pq, heapq.heappop(pq)+1) for _ in range(k)], __import__('functools').reduce(lambda a,b:(a*b)%1000000007, pq, 1))[2])(list(nums)),
       [([0,4], 5), ([6,3,3,2], 2), ([1,1,1], 3), ([5], 4), ([2,3], 1), ([0,0,0], 3), ([4,5,6], 2), ([1,10], 5)]),
    _p('am-heap-relative-ranks', 'Assign Athlete Medal Ranks', 'Easy', 'Heap', ['Heap', 'Sorting'], 'relativeRanks', ['scores'],
       'Rank scores descending: "Gold", "Silver", "Bronze", then "4", "5", ...',
       lambda sc: (lambda mp: [mp[x] for x in sc])({v: ('Gold' if i==0 else 'Silver' if i==1 else 'Bronze' if i==2 else str(i+1)) for i, v in enumerate(sorted(sc, reverse=True))}),
       [([5,4,3,2,1],), ([10,3,8,9,4],), ([7],), ([1,2],), ([100,50,75],), ([9,1,5,3],), ([40,10,30,20],), ([8,6,4,2],)]),
    _p('am-heap-min-stones-k', 'Remove Stones Minimize Total', 'Medium', 'Heap', ['Heap', 'Greedy'], 'minStoneSum', ['piles', 'k'],
       'Each operation removes floor(pile/2) from any pile. Repeat k times and return minimum remaining sum.',
       lambda p, k: (lambda pq: (heapq.heapify(pq), [heapq.heappush(pq, -((-heapq.heappop(pq)+1)//2)) for _ in range(k)], -sum(pq))[2])([-x for x in p]),
       [([5,4,9], 2), ([4,3,6,7], 3), ([10], 2), ([1,1,1], 5), ([8,8], 2), ([100], 3), ([7,5,3], 1), ([2,4,6,8], 4)]),

    # ── Matrix / Grid (79-100) ──
    _p('am-mat-transpose', 'Transpose Rectangular Matrix', 'Easy', 'Matrix', ['Matrix'], 'transposeMat', ['mat'],
       'Return the transpose of matrix `mat` (rows become columns).',
       lambda mat: [list(r) for r in zip(*mat)],
       _c_mat()),
    _p('am-mat-rotate-90', 'Rotate Square Matrix 90 CW', 'Medium', 'Matrix', ['Matrix'], 'rotate90', ['mat'],
       'Rotate an n x n matrix 90 degrees clockwise.',
       lambda mat: [list(r[::-1]) for r in zip(*mat)],
       [([[1,2,3],[4,5,6],[7,8,9]],), ([[1,2],[3,4]],), ([[5]],), ([[1,0],[0,1]],), ([[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]],), ([[9,8],[7,6]],), ([[1,1],[2,2]],), ([[4,2,1],[3,9,5],[7,6,8]],)]),
    _p('am-mat-spiral-order', 'Matrix Spiral Traversal Order', 'Medium', 'Matrix', ['Matrix'], 'spiralOrder', ['mat'],
       'Return all elements of `mat` in clockwise spiral order starting from top-left.',
       lambda mat: (lambda m: (lambda f: f(f, m, []))(lambda self, g, res: res if not g or not g[0] else self(self, [list(r) for r in zip(*g[1:])][::-1], res + list(g[0]))))(mat),
       _c_mat()),
    _p('am-mat-diagonal-sum', 'Primary Plus Secondary Diagonal', 'Easy', 'Matrix', ['Matrix'], 'diagonalSum', ['mat'],
       'For a square matrix, return the sum of primary and secondary diagonals (count center cell once).',
       lambda mat: sum(mat[i][i] + (mat[i][len(mat)-1-i] if i != len(mat)-1-i else 0) for i in range(len(mat))),
       [([[1,2,3],[4,5,6],[7,8,9]],), ([[1,1,1,1],[1,1,1,1],[1,1,1,1],[1,1,1,1]],), ([[5]],), ([[1,2],[3,4]],), ([[0,1],[2,3]],), ([[-1,-2],[-3,-4]],), ([[2,0,3],[0,5,0],[4,0,6]],), ([[9,1],[1,9]],)]),
    _p('am-mat-set-zeros', 'Set Matrix Zero Rows and Cols', 'Medium', 'Matrix', ['Matrix'], 'setMatZeros', ['mat'],
       'If an element is 0, set its entire row and column to 0.',
       lambda mat: (lambda zr, zc: [[0 if r in zr or c in zc else mat[r][c] for c in range(len(mat[0]))] for r in range(len(mat))])({r for r in range(len(mat)) for c in range(len(mat[0])) if mat[r][c]==0}, {c for r in range(len(mat)) for c in range(len(mat[0])) if mat[r][c]==0}),
       [([[1,1,1],[1,0,1],[1,1,1]],), ([[0,1,2,0],[3,4,5,2],[1,3,1,5]],), ([[1]],), ([[0]],), ([[1,2],[3,4]],), ([[1,0],[0,1]],), ([[2,3,4],[5,0,6]],), ([[1,1],[1,0]],)]),
    _p('am-mat-reshape', 'Reshape Matrix to R x C', 'Easy', 'Matrix', ['Matrix'], 'reshapeMat', ['mat', 'r', 'c'],
       'Reshape `mat` row-major into r x c if element counts match; otherwise return original `mat`.',
       lambda mat, r, c: (lambda flat: [flat[i*c:(i+1)*c] for i in range(r)] if len(flat)==r*c else mat)([x for row in mat for x in row]),
       [([[1,2],[3,4]], 1, 4), ([[1,2],[3,4]], 2, 4), ([[1,2,3],[4,5,6]], 3, 2), ([[1,2,3,4]], 2, 2), ([[5]], 1, 1), ([[1,2],[3,4],[5,6]], 2, 3), ([[1,2],[3,4]], 4, 1), ([[1,2,3]], 3, 1)]),
    _p('am-mat-toeplitz-check', 'Check Toeplitz Matrix', 'Easy', 'Matrix', ['Matrix'], 'isToeplitz', ['mat'],
       'Return True if every top-left to bottom-right diagonal holds identical values.',
       lambda mat: all(mat[r][c]==mat[r-1][c-1] for r in range(1,len(mat)) for c in range(1,len(mat[0]))),
       [([[1,2,3,4],[5,1,2,3],[9,5,1,2]],), ([[1,2],[2,2]],), ([[5]],), ([[1,2,3]],), ([[1],[2],[3]],), ([[1,2],[3,1]],), ([[7,7],[7,7]],), ([[1,2,3],[4,1,2]],)]),
    _p('am-mat-flip-invert', 'Flip Horizontal and Invert Bits', 'Easy', 'Matrix', ['Matrix'], 'flipInvert', ['img'],
       'Reverse each row of a binary matrix and flip every 0 to 1 and 1 to 0.',
       lambda img: [[1-x for x in r[::-1]] for r in img],
       [([[1,1,0],[1,0,1],[0,0,0]],), ([[1,0,0],[0,1,0],[1,1,1]],), ([[0]],), ([[1]],), ([[1,0]],), ([[0,1],[1,0]],), ([[1,1,1]],), ([[0,0],[1,1]],)]),
    _p('am-mat-lucky-numbers', 'Lucky Numbers in Matrix', 'Easy', 'Matrix', ['Matrix'], 'luckyNums', ['mat'],
       'Return sorted values that are both the minimum in their row and maximum in their column.',
       lambda mat: (lambda rmins, cmaxs: sorted(mat[r][c] for r in range(len(mat)) for c in range(len(mat[0])) if mat[r][c]==rmins[r] and mat[r][c]==cmaxs[c]))([min(r) for r in mat], [max(col) for col in zip(*mat)]),
       [([[3,7,8],[9,11,13],[15,16,17]],), ([[1,10,4,2],[9,3,8,7],[15,16,17,12]],), ([[7,8],[1,2]],), ([[5]],), ([[1,2],[3,4]],), ([[10,20],[30,40]],), ([[3,6],[7,1],[5,2]],), ([[9,8,7],[6,5,4]],)]),
    _p('am-mat-count-negatives', 'Count Negative Numbers in Grid', 'Easy', 'Matrix', ['Matrix', 'Binary Search'], 'countNegatives', ['mat'],
       'Return the total count of strictly negative integers inside the matrix.',
       lambda mat: sum(1 for r in mat for x in r if x < 0),
       [([[4,3,2,-1],[3,2,1,-1],[1,1,-1,-2],[-1,-1,-2,-3]],), ([[3,2],[1,0]],), ([[-1]],), ([[1,2]],), ([[-5,-2],[0,1]],), ([[0,0],[0,0]],), ([[-1,-1],[-1,-1]],), ([[5,-1,3],[-2,4,0]],)]),
    _p('am-mat-island-perimeter', 'Compute Island Perimeter', 'Easy', 'Matrix', ['Matrix', 'DFS'], 'islandPerim', ['grid'],
       'Return the perimeter of the land mass (1 = land, 0 = water) in the grid.',
       lambda g: sum(4 - sum(1 for dr,dc in ((1,0),(-1,0),(0,1),(0,-1)) if 0<=r+dr<len(g) and 0<=c+dc<len(g[0]) and g[r+dr][c+dc]==1) for r in range(len(g)) for c in range(len(g[0])) if g[r][c]==1),
       [([[0,1,0,0],[1,1,1,0],[0,1,0,0],[1,1,0,0]],), ([[1]],), ([[1,0]],), ([[1,1],[1,1]],), ([[0,0],[0,0]],), ([[1,1,1]],), ([[1],[1],[1]],), ([[1,0,1],[1,1,1]],)]),
    _p('am-mat-count-islands', 'Count Connected Land Islands', 'Medium', 'Matrix', ['Matrix', 'DFS', 'BFS'], 'numIslands', ['grid'],
       'Count 4-directionally connected components of 1s in a binary grid.',
       _num_islands,
       [([[1,1,0,0,0],[1,1,0,0,0],[0,0,1,0,0],[0,0,0,1,1]],), ([[1,1,1],[0,1,0],[1,1,1]],), ([[0,0],[0,0]],), ([[1]],), ([[1,0,1],[0,1,0],[1,0,1]],), ([[1,1],[1,1]],), ([[0,1,0]],), ([[1,0,0],[0,0,1],[0,1,0]],)]),
    _p('am-mat-max-island-area', 'Maximum Area of an Island', 'Medium', 'Matrix', ['Matrix', 'DFS'], 'maxIslandArea', ['grid'],
       'Return the largest 4-directional connected component area of 1s in a binary grid (0 if none).',
       _max_island_area,
       [([[0,0,1,0,0],[0,1,1,1,0],[0,0,0,0,1],[1,1,0,0,1]],), ([[0,0,0]],), ([[1,1],[1,0]],), ([[1]],), ([[1,0,1],[0,1,0]],), ([[1,1,1],[1,1,1]],), ([[0,1,1,0],[0,1,0,0]],), ([[1,0,0,1],[1,0,1,1]],)]),
    _p('am-mat-search-sorted-2d', 'Search Row-Col Sorted Matrix', 'Medium', 'Matrix', ['Matrix', 'Binary Search'], 'searchMat2D', ['mat', 'target'],
       'Return True if target exists anywhere inside the matrix.',
       lambda mat, t: any(x == t for r in mat for x in r),
       [([[1,4,7,11],[2,5,8,12],[3,6,9,16]], 5), ([[1,4,7,11],[2,5,8,12]], 20), ([[5]], 5), ([[5]], 1), ([[-3,-1],[0,2]], -1), ([[1,2],[3,4]], 3), ([[10,20],[30,40]], 15), ([[1,3,5]], 5)]),
    _p('am-mat-row-max-sum', 'Row With Maximum Sum Index', 'Easy', 'Matrix', ['Matrix'], 'maxSumRowIdx', ['mat'],
       'Return the 0-based index of the row with the largest sum (tie-break by smallest index).',
       lambda mat: max(range(len(mat)), key=lambda i: (sum(mat[i]), -i)),
       _c_mat()),
    _p('am-mat-diagonal-traverse', 'Zigzag Diagonal Matrix Traverse', 'Medium', 'Matrix', ['Matrix'], 'diagTraverse', ['mat'],
       'Return elements traversed along anti-diagonals alternating direction (up-right, then down-left).',
       lambda mat: (lambda R, C, d: [([d.setdefault(r+c, []).append(mat[r][c]) for r in range(R) for c in range(C)]) and None] and [x for k in sorted(d) for x in (d[k][::-1] if k%2==0 else d[k])])(len(mat), len(mat[0]), {}),
       _c_mat()),
    _p('am-mat-equal-row-col', 'Count Equal Row and Column Pairs', 'Medium', 'Matrix', ['Matrix', 'Hash Table'], 'equalRowColPairs', ['mat'],
       'Return the number of pairs (r, c) where row r equals column c element-by-element.',
       lambda mat: sum(1 for r in mat for c in zip(*mat) if tuple(r)==c),
       [([[3,2,1],[1,7,6],[2,7,7]],), ([[3,1,2,2],[1,4,4,5],[2,4,2,2],[2,4,2,2]],), ([[5]],), ([[1,1],[1,1]],), ([[1,2],[3,4]],), ([[1,2],[2,1]],), ([[0,1,0],[1,0,1],[0,1,0]],), ([[2,3],[3,2]],)]),
    _p('am-mat-special-positions', 'Count Special Binary Positions', 'Easy', 'Matrix', ['Matrix'], 'countSpecialPos', ['mat'],
       'Count cells (r, c) containing 1 where all other cells in row r and column c are 0.',
       lambda mat: (lambda rs, cs: sum(1 for r in range(len(mat)) for c in range(len(mat[0])) if mat[r][c]==1 and rs[r]==1 and cs[c]==1))([sum(r) for r in mat], [sum(col) for col in zip(*mat)]),
       [([[1,0,0],[0,0,1],[1,0,0]],), ([[1,0,0],[0,1,0],[0,0,1]],), ([[0,0],[0,0]],), ([[1]],), ([[1,1],[1,1]],), ([[0,1,0],[1,0,0],[0,0,1]],), ([[1,0,0,0],[0,1,0,0],[0,0,1,1]],), ([[0,0,1],[1,0,0]],)]),
    _p('am-mat-max-increase-skyline', 'Max Increase Keeping Skyline', 'Medium', 'Matrix', ['Matrix', 'Greedy'], 'maxSkylineInc', ['grid'],
       'Return the maximum total height increase without changing the row max or column max skylines.',
       lambda g: (lambda rm, cm: sum(min(rm[r], cm[c]) - g[r][c] for r in range(len(g)) for c in range(len(g[0]))))([max(r) for r in g], [max(c) for c in zip(*g)]),
       [([[3,0,8,4],[2,4,5,7],[9,2,6,3],[0,3,1,0]],), ([[0,0,0],[0,0,0],[0,0,0]],), ([[1,2],[3,4]],), ([[5]],), ([[9,1],[1,9]],), ([[2,5,3],[4,1,6]],), ([[1,1,1],[2,2,2]],), ([[3,1,2],[4,6,5]],)]),
    _p('am-mat-shift-2d-k', 'Shift 2D Grid Right by K', 'Easy', 'Matrix', ['Matrix'], 'shiftGrid', ['grid', 'k'],
       'Flatten row-major, shift right by k steps, and return the reshaped grid.',
       lambda g, k: (lambda R, C, f: (lambda s: [s[i*C:(i+1)*C] for i in range(R)])(f[-(k%len(f)):]+f[:-(k%len(f))] if k%len(f) else f))(len(g), len(g[0]), [x for r in g for x in r]),
       [([[1,2,3],[4,5,6],[7,8,9]], 1), ([[3,8,1,9],[19,7,2,5],[4,6,11,10],[12,0,21,13]], 4), ([[1,2],[3,4]], 4), ([[5]], 10), ([[1,2,3]], 2), ([[1],[2],[3]], 1), ([[1,2],[3,4]], 1), ([[9,8],[7,6]], 3)]),
    _p('am-mat-saddle-min-max', 'Count Cells Strictly > All Neighbors', 'Easy', 'Matrix', ['Matrix'], 'countGridPeaks', ['mat'],
       'Count cells strictly greater than every existing 4-directional neighbor.',
       lambda mat: sum(1 for r in range(len(mat)) for c in range(len(mat[0])) if all(mat[r][c]>mat[r+dr][c+dc] for dr,dc in ((1,0),(-1,0),(0,1),(0,-1)) if 0<=r+dr<len(mat) and 0<=c+dc<len(mat[0]))),
       _c_mat()),
    _p('am-mat-border-sum', 'Sum of Outer Border Elements', 'Easy', 'Matrix', ['Matrix'], 'borderSum', ['mat'],
       'Return the sum of all cells located on the outer perimeter of `mat`.',
       lambda mat: sum(mat[r][c] for r in range(len(mat)) for c in range(len(mat[0])) if r==0 or c==0 or r==len(mat)-1 or c==len(mat[0])-1),
       _c_mat()),
]
