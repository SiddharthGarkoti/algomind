"""
On-demand Test Suite Loader for AlgoMind Arena & Versus IDEs.

Resolution order for `get_test_suite(slug)`:
1. Persisted verified suites in `Backend/dsa/testsuites/<slug>.json.gz` (curated problems, ~600 cases each).
2. Deterministic seeded generators in `Backend/dsa/generated_specs.json.gz` (1,000 generated pattern problems,
   expanding 100-1000 verified edge + random cases on demand in < 10ms without bloating the repo).
"""

import gzip
import json
import os
import random
from functools import lru_cache

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SUITES_DIR = os.path.join(BASE_DIR, 'testsuites')
GEN_SPECS_PATH = os.path.join(BASE_DIR, 'generated_specs.json.gz')
LC_GT_PATH = os.path.join(BASE_DIR, 'lc_ground_truth.json.gz')


def _safe_slug(slug: str) -> str:
    return ''.join(c for c in (slug or '').lower().strip() if c.isalnum() or c in '-_')


@lru_cache(maxsize=64)
def _load_curated_suite(slug: str):
    path = os.path.join(SUITES_DIR, f'{slug}.json.gz')
    if not os.path.exists(path):
        return None
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        data = json.load(f)
    return data if isinstance(data, list) else data.get('cases')


@lru_cache(maxsize=1)
def _load_generated_specs():
    if not os.path.exists(GEN_SPECS_PATH):
        return {}
    with gzip.open(GEN_SPECS_PATH, 'rt', encoding='utf-8') as f:
        data = json.load(f)
    return data if isinstance(data, dict) else {}


@lru_cache(maxsize=1)
def _load_lc_ground_truth():
    if not os.path.exists(LC_GT_PATH):
        return {}
    with gzip.open(LC_GT_PATH, 'rt', encoding='utf-8') as f:
        data = json.load(f)
    return data if isinstance(data, dict) else {}


def _solve_spec(spec: dict, inp: list):
    """Exact deterministic reference evaluator for each parameterized problem template."""
    fam = spec['fam']
    p = spec.get('p', {})

    if fam == 'sum_filter':
        arr = inp[0]
        mode = p['mode']
        if mode == 'range':
            return sum(x for x in arr if p['lo'] <= x <= p['hi'])
        if mode == 'mod':
            return sum(x for x in arr if x % p['m'] == p['r'])
        if mode == 'abs_gt':
            return sum(x for x in arr if abs(x) > p['k'])
        return sum(x for x in arr if x > p['k'])

    if fam == 'count_filter':
        arr = inp[0]
        mode = p['mode']
        if mode == 'range':
            return sum(1 for x in arr if p['lo'] <= x <= p['hi'])
        if mode == 'mod':
            return sum(1 for x in arr if x % p['m'] == p['r'])
        if mode == 'peak':
            return sum(1 for i in range(1, len(arr) - 1) if arr[i] > arr[i - 1] and arr[i] > arr[i + 1])
        return sum(1 for i in range(1, len(arr)) if arr[i] - arr[i - 1] >= p['d'])

    if fam == 'subarray_sum_eq_k':
        arr = inp[0]
        k = p['k']
        seen = {0: 1}
        cur = ans = 0
        for x in arr:
            cur += x
            ans += seen.get(cur - k, 0)
            seen[cur] = seen.get(cur, 0) + 1
        return ans

    if fam == 'subarray_div_k':
        arr = inp[0]
        k = p['k']
        seen = {0: 1}
        cur = ans = 0
        for x in arr:
            cur = (cur + x) % k
            ans += seen.get(cur, 0)
            seen[cur] = seen.get(cur, 0) + 1
        return ans

    if fam == 'kadane_variant':
        arr = inp[0]
        mode = p['mode']
        if mode == 'max_sub':
            cur = best = arr[0]
            for x in arr[1:]:
                cur = max(x, cur + x)
                best = max(best, cur)
            return best
        if mode == 'min_sub':
            cur = best = arr[0]
            for x in arr[1:]:
                cur = min(x, cur + x)
                best = min(best, cur)
            return best
        if mode == 'max_len_pos':
            best = cur = 0
            for x in arr:
                cur = cur + 1 if x > 0 else 0
                best = max(best, cur)
            return best
        # circular max subarray
        tot = sum(arr)
        cur_max = best_max = arr[0]
        cur_min = best_min = arr[0]
        for x in arr[1:]:
            cur_max = max(x, cur_max + x)
            best_max = max(best_max, cur_max)
            cur_min = min(x, cur_min + x)
            best_min = min(best_min, cur_min)
        return best_max if best_max < 0 else max(best_max, tot - best_min)

    if fam == 'sliding_window_sum':
        arr = inp[0]
        w = p['w']
        if len(arr) < w:
            return 0
        cur = sum(arr[:w])
        best = cur
        for i in range(w, len(arr)):
            cur += arr[i] - arr[i - w]
            if p['mode'] == 'max':
                if cur > best:
                    best = cur
            else:
                if cur < best:
                    best = cur
        return best

    if fam == 'sliding_window_distinct':
        arr = inp[0]
        k = p['k']
        cnt = {}
        left = best = 0
        for right, x in enumerate(arr):
            cnt[x] = cnt.get(x, 0) + 1
            while len(cnt) > k:
                lv = arr[left]
                cnt[lv] -= 1
                if cnt[lv] == 0:
                    del cnt[lv]
                left += 1
            if right - left + 1 > best:
                best = right - left + 1
        return best

    if fam == 'two_pointers_pairs':
        arr = sorted(inp[0])
        target = p['t']
        mode = p['mode']
        l, r = 0, len(arr) - 1
        ans = 0
        while l < r:
            s = arr[l] + arr[r]
            if mode == 'le':
                if s <= target:
                    ans += r - l
                    l += 1
                else:
                    r -= 1
            else:
                if s >= target:
                    ans += r - l
                    r -= 1
                else:
                    l += 1
        return ans

    if fam == 'binary_search_bound':
        arr = sorted(inp[0])
        t = p['t']
        mode = p['mode']
        l, r = 0, len(arr)
        while l < r:
            m = (l + r) // 2
            if mode == 'lower':
                if arr[m] < t:
                    l = m + 1
                else:
                    r = m
            else:
                if arr[m] <= t:
                    l = m + 1
                else:
                    r = m
        return l

    if fam == 'monotonic_stack':
        arr = inp[0]
        mode = p['mode']
        n = len(arr)
        st = []
        if mode == 'next_greater_dist':
            res = [0] * n
            for i in range(n):
                while st and arr[i] > arr[st[-1]]:
                    j = st.pop()
                    res[j] = i - j
                st.append(i)
            return sum(res)
        if mode == 'next_smaller_dist':
            res = [0] * n
            for i in range(n):
                while st and arr[i] < arr[st[-1]]:
                    j = st.pop()
                    res[j] = i - j
                st.append(i)
            return sum(res)
        # largest rectangle in histogram (positive heights)
        hs = [max(0, x) for x in arr] + [0]
        best = 0
        for i, h in enumerate(hs):
            while st and hs[st[-1]] > h:
                height = hs[st.pop()]
                width = i if not st else i - st[-1] - 1
                best = max(best, height * width)
            st.append(i)
        return best

    if fam == 'dp_house_robber':
        arr = [max(0, x) for x in inp[0]]
        mode = p['mode']
        if not arr:
            return 0
        if mode == 'linear':
            p2 = p1 = 0
            for x in arr:
                p2, p1 = p1, max(p1, p2 + x)
            return p1
        # skip k elements cooldown
        gap = p['gap']
        n = len(arr)
        dp = [0] * (n + 1)
        for i in range(1, n + 1):
            take = arr[i - 1] + (dp[i - gap - 1] if i - gap - 1 >= 0 else 0)
            dp[i] = max(dp[i - 1], take)
        return dp[n]

    if fam == 'dp_climb_mod':
        n = inp[0]
        step = p['step']
        mod = p['mod']
        dp = [0] * (n + 1)
        dp[0] = 1
        for i in range(1, n + 1):
            s = 0
            for k in range(1, step + 1):
                if i - k >= 0:
                    s += dp[i - k]
            dp[i] = s % mod
        return dp[n]

    if fam == 'dp_lis':
        arr = inp[0]
        mode = p['mode']
        from bisect import bisect_left, bisect_right
        tails = []
        for x in arr:
            idx = bisect_left(tails, x) if mode == 'strict' else bisect_right(tails, x)
            if idx == len(tails):
                tails.append(x)
            else:
                tails[idx] = x
        return len(tails)

    if fam == 'dp_coin_count':
        amt = inp[0]
        coins = p['coins']
        mod = p['mod']
        dp = [0] * (amt + 1)
        dp[0] = 1
        for c in coins:
            for a in range(c, amt + 1):
                dp[a] = (dp[a] + dp[a - c]) % mod
        return dp[amt]

    if fam == 'bit_ops':
        arr = inp[0]
        mode = p['mode']
        if mode == 'xor_all':
            x = 0
            for v in arr:
                x ^= abs(v)
            return x
        if mode == 'popcount_sum':
            return sum(bin(abs(v)).count('1') for v in arr)
        if mode == 'and_all':
            if not arr:
                return 0
            a = abs(arr[0])
            for v in arr[1:]:
                a &= abs(v)
            return a
        o = 0
        for v in arr:
            o |= abs(v)
        return o

    if fam == 'number_theory':
        n = inp[0]
        mode = p['mode']
        if mode == 'count_primes':
            if n < 2:
                return 0
            sieve = bytearray(b'\x01') * (n + 1)
            sieve[0] = sieve[1] = 0
            i = 2
            while i * i <= n:
                if sieve[i]:
                    sieve[i * i:n + 1:i] = b'\x00' * (((n - i * i) // i) + 1)
                i += 1
            return int(sum(sieve))
        if mode == 'divisor_sum':
            s = 0
            i = 1
            while i * i <= n:
                if n % i == 0:
                    s += i
                    if i != n // i:
                        s += n // i
                i += 1
            return s
        if mode == 'digit_sum_pow':
            pw = p['pw']
            return sum(int(c) ** pw for c in str(abs(n)))
        if mode == 'mod_pow':
            return pow(p['base'], n, p['mod'])
        # gcd sum with m
        import math
        m = p['m']
        return sum(math.gcd(i, m) for i in range(1, n + 1))

    if fam == 'string_algo':
        s = inp[0]
        mode = p['mode']
        if mode == 'longest_pal':
            best = 1 if s else 0
            for i in range(len(s)):
                for l, r in ((i, i), (i, i + 1)):
                    while l >= 0 and r < len(s) and s[l] == s[r]:
                        if r - l + 1 > best:
                            best = r - l + 1
                        l -= 1
                        r += 1
            return best
        if mode == 'count_vowels':
            return sum(1 for c in s if c in 'aeiouAEIOU')
        if mode == 'distinct_chars':
            return len(set(s))
        if mode == 'max_freq':
            if not s:
                return 0
            cnt = {}
            for c in s:
                cnt[c] = cnt.get(c, 0) + 1
            return max(cnt.values())
        if mode == 'min_changes_pal':
            l, r, ans = 0, len(s) - 1, 0
            while l < r:
                if s[l] != s[r]:
                    ans += 1
                l += 1
                r -= 1
            return ans
        # longest run of same char
        if not s:
            return 0
        best = cur = 1
        for i in range(1, len(s)):
            cur = cur + 1 if s[i] == s[i - 1] else 1
            if cur > best:
                best = cur
        return best

    if fam == 'array_transform':
        arr = inp[0]
        mode = p['mode']
        if mode == 'equilibrium_count':
            tot = sum(arr)
            left = ans = 0
            for x in arr:
                if left == tot - left - x:
                    ans += 1
                left += x
            return ans
        if mode == 'max_gap_sorted':
            if len(arr) < 2:
                return 0
            sa = sorted(arr)
            return max(sa[i] - sa[i - 1] for i in range(1, len(sa)))
        if mode == 'kth_smallest':
            sa = sorted(arr)
            idx = min(len(sa) - 1, max(0, p['k'] - 1))
            return sa[idx]
        if mode == 'majority_freq':
            if not arr:
                return 0
            cnt = {}
            for x in arr:
                cnt[x] = cnt.get(x, 0) + 1
            return max(cnt.values())
        # product of min and max
        return min(arr) * max(arr) if arr else 0

    if fam == 'greedy_jump':
        arr = [max(0, x) for x in inp[0]]
        mode = p['mode']
        if mode == 'min_jumps':
            n = len(arr)
            if n <= 1:
                return 0
            jumps = cur_end = farthest = 0
            for i in range(n - 1):
                farthest = max(farthest, i + arr[i])
                if i == cur_end:
                    if farthest <= i:
                        return -1
                    jumps += 1
                    cur_end = farthest
            return jumps
        # greedy max non-overlapping fixed-length tasks starting at arr[i] with length L
        L = p['len']
        ends = sorted((x, x + L) for x in arr)
        cnt = 0
        last_end = -10**18
        for s, e in ends:
            if s >= last_end:
                cnt += 1
                last_end = e
        return cnt

    raise ValueError(f'Unknown family: {fam}')


def _gen_inputs_for_spec(spec: dict, count: int) -> list:
    rng = random.Random(spec['seed'])
    in_type = spec['in_type']
    p = spec.get('p', {})
    inputs = []

    if in_type == 'arr':
        lo, hi = p.get('vlo', -50), p.get('vhi', 50)
        nmin, nmax = p.get('nmin', 1), p.get('nmax', 40)
        # Edge cases first
        edges = [
            [0],
            [lo],
            [hi],
            [1, 1, 1, 1],
            [lo, hi, lo, hi],
            [i for i in range(nmin, min(nmax, nmin + 12))],
            [i for i in range(min(nmax, nmin + 12), nmin - 1, -1)],
            [0] * max(nmin, 5),
        ]
        for e in edges:
            if len(e) >= nmin:
                inputs.append([e])
        while len(inputs) < count:
            n = rng.randint(nmin, nmax)
            inputs.append([[rng.randint(lo, hi) for _ in range(n)]])

    elif in_type == 'pos_arr':
        hi = p.get('vhi', 40)
        nmin, nmax = p.get('nmin', 1), p.get('nmax', 35)
        edges = [
            [1],
            [0],
            [hi],
            [1] * max(nmin, 6),
            [0] * max(nmin, 5),
            [2, 3, 1, 1, 4],
            [1, 2, 3, 4, 5, 6],
        ]
        for e in edges:
            if len(e) >= nmin:
                inputs.append([e])
        while len(inputs) < count:
            n = rng.randint(nmin, nmax)
            inputs.append([[rng.randint(0, hi) for _ in range(n)]])

    elif in_type == 'int':
        lo, hi = p.get('vlo', 0), p.get('vhi', 200)
        for v in [lo, lo + 1, min(hi, lo + 2), min(hi, 10), min(hi, 25), hi]:
            inputs.append([v])
        while len(inputs) < count:
            inputs.append([rng.randint(lo, hi)])

    elif in_type == 'str':
        alpha = p.get('alpha', 'abcde')
        nmin, nmax = p.get('nmin', 1), p.get('nmax', 45)
        edges = [
            alpha[0],
            alpha[0] * 6,
            alpha,
            alpha + alpha[::-1],
            ''.join(alpha[i % len(alpha)] for i in range(12)),
        ]
        for e in edges:
            inputs.append([e])
        while len(inputs) < count:
            n = rng.randint(nmin, nmax)
            inputs.append([''.join(rng.choice(alpha) for _ in range(n))])

    return inputs[:count]


def _format_raw_stdin(spec: dict, inp: list) -> str:
    val = inp[0]
    if spec['in_type'] in ('arr', 'pos_arr'):
        return f"{len(val)}\n" + ' '.join(str(x) for x in val)
    return str(val)


def _format_display_input(spec: dict, inp: list) -> str:
    val = inp[0]
    if spec['in_type'] in ('arr', 'pos_arr'):
        return json.dumps(val)
    return json.dumps(val) if spec['in_type'] == 'str' else str(val)


def expand_generated_suite(slug: str, limit: int = None):
    specs = _load_generated_specs()
    spec = specs.get(slug)
    if not spec:
        return None
    count = limit or int(spec.get('count', 600))
    inputs = _gen_inputs_for_spec(spec, count)
    cases = []
    for i, inp in enumerate(inputs):
        expected = _solve_spec(spec, inp)
        raw = _format_raw_stdin(spec, inp)
        cases.append({
            'label': f'Case {i + 1}',
            'input': _format_display_input(spec, inp),
            'raw_stdin': raw,
            'expected': str(expected),
        })
    return cases


def get_test_suite(slug: str):
    key = _safe_slug(slug)
    if not key:
        return None
    curated = _load_curated_suite(key)
    if curated:
        return curated
    gen = expand_generated_suite(key)
    if gen:
        return gen
    lc = _load_lc_ground_truth().get(key)
    return lc if lc else None


def get_suite_count(slug: str) -> int:
    suite = get_test_suite(slug)
    return len(suite) if suite else 0
