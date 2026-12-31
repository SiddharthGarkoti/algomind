"""
Generate & strictly verify comprehensive test suites for all 12 curated Arena problems.

Saves compact gzipped JSON files to `Backend/dsa/testsuites/<slug>.json.gz`.
For each problem:
1. Builds deterministic edge cases + seeded random unique cases (up to 600 cases).
   - `climbing-stairs` emits all 45 valid 32-bit-safe inputs (1..45) with zero duplicates/overflow.
   - `department-highest-salary` emits 200 distinct real SQL schemas (ties, single dept, multi dept).
2. Runs the problem's real reference solution through `execute_code(..., code_mode='leetcode')`.
3. Asserts 100% Accepted AND asserts a deliberately wrong solution is rejected (Wrong Answer).
"""

import gzip
import json
import os
import random
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from dsa.runner import execute_code

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'testsuites')
os.makedirs(OUT_DIR, exist_ok=True)


def _fmt_arr_stdin(arr):
    return f"{len(arr)}\n" + ' '.join(str(x) for x in arr)


def _save_suite(slug, cases):
    path = os.path.join(OUT_DIR, f'{slug}.json.gz')
    with gzip.open(path, 'wt', encoding='utf-8') as f:
        json.dump(cases, f, separators=(',', ':'))
    return os.path.getsize(path)


def build_majority_element():
    rng = random.Random(101)
    seen = set()
    cases = []

    def add(arr):
        key = tuple(arr)
        if key in seen:
            return
        seen.add(key)
        # Boyer-Moore
        c = k = 0
        for x in arr:
            if k == 0:
                c = x
            k += 1 if x == c else -1
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': json.dumps(arr),
            'raw_stdin': _fmt_arr_stdin(arr),
            'expected': str(c),
        })

    for e in [
        [7, 0, 0, 1, 7, 7, 2, 7, 7],
        [1, 1, 1, 2, 1, 2],
        [3, 2, 3],
        [1],
        [-1],
        [-1, -1, -1, -1],
        [0, 0, 0],
        [1000000000, -1000000000, 1000000000],
        [2, 2, 1, 1, 1, 2, 2],
        [5, 5, 5, 1, 2],
    ]:
        add(e)

    while len(cases) < 600:
        n = rng.randint(1, 45)
        maj = rng.randint(-1000, 1000)
        maj_cnt = n // 2 + 1 + rng.randint(0, max(0, n - (n // 2 + 1)))
        arr = [maj] * maj_cnt + [rng.randint(-1000, 1000) for _ in range(n - maj_cnt)]
        rng.shuffle(arr)
        add(arr)

    ref = """class Solution:
    def majorityElement(self, nums: list[int]) -> int:
        c = k = 0
        for x in nums:
            if k == 0: c = x
            k += 1 if x == c else -1
        return c"""
    wrong = "class Solution:\n    def majorityElement(self, nums: list[int]) -> int:\n        return 9999999"
    return 'majority-element', 'python', cases, ref, wrong


def build_two_sum():
    rng = random.Random(102)
    seen = set()
    cases = []

    def solve(nums, target):
        mp = {}
        for i, x in enumerate(nums):
            if target - x in mp:
                return [mp[target - x], i]
            mp[x] = i
        return []

    def add(nums, target):
        key = (tuple(nums), target)
        if key in seen:
            return
        seen.add(key)
        ans = solve(nums, target)
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'nums = {json.dumps(nums)}, target = {target}',
            'raw_stdin': f"{len(nums)} {target}\n" + ' '.join(str(x) for x in nums),
            'expected': json.dumps(ans),
        })

    add([2, 7, 11, 15], 9)
    add([3, 2, 4], 6)
    add([3, 3], 6)
    add([-1, -2, -3, -4, -5], -8)
    add([0, 4, 3, 0], 0)
    add([-1000000, 1000000], 0)

    while len(cases) < 600:
        n = rng.randint(2, 35)
        vals = rng.sample(range(-500, 500), n)
        i, j = sorted(rng.sample(range(n), 2))
        target = vals[i] + vals[j]
        # Ensure unique solution
        cnt = 0
        s = set()
        for x in vals:
            if target - x in s:
                cnt += 1
            s.add(x)
        if cnt == 1:
            add(vals, target)

    ref = """class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
        return []"""
    wrong = "class Solution:\n    def twoSum(self, nums: list[int], target: int) -> list[int]:\n        return [0, 0]"
    return 'two-sum', 'python', cases, ref, wrong


def build_valid_parentheses():
    rng = random.Random(103)
    seen = set()
    cases = []

    def is_valid(s):
        st = []
        mp = {')': '(', '}': '{', ']': '['}
        for c in s:
            if c in mp:
                if not st or st.pop() != mp[c]:
                    return False
            else:
                st.append(c)
        return not st

    def add(s):
        if s in seen:
            return
        seen.add(s)
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f's = "{s}"',
            'raw_stdin': s,
            'expected': 'true' if is_valid(s) else 'false',
        })

    for e in ['()', '()[]{}', '(]', '([)]', '{[]}', '(', ')', '((()))', '{[()()]}', '{{{{', '}}}}', '[]{}()', ')(', '[', ']{', '({[]})']:
        add(e)

    def gen_valid(pairs):
        out = []
        stack = []
        opens = ['(', '[', '{']
        close = {'(': ')', '[': ']', '{': '}'}
        rem = pairs
        while rem > 0 or stack:
            if rem > 0 and (not stack or rng.random() < 0.55):
                ch = rng.choice(opens)
                out.append(ch)
                stack.append(ch)
                rem -= 1
            else:
                out.append(close[stack.pop()])
        return ''.join(out)

    chars = '()[]{}'
    while len(cases) < 600:
        if rng.random() < 0.5:
            s = gen_valid(rng.randint(1, 20))
        else:
            s = ''.join(rng.choice(chars) for _ in range(rng.randint(1, 30)))
        add(s)

    ref = """class Solution:
    def isValid(self, s: str) -> bool:
        st = []
        mp = {')': '(', '}': '{', ']': '['}
        for c in s:
            if c in mp:
                if not st or st.pop() != mp[c]:
                    return False
            else:
                st.append(c)
        return not st"""
    wrong = "class Solution:\n    def isValid(self, s: str) -> bool:\n        return True"
    return 'valid-parentheses', 'python', cases, ref, wrong


def build_buy_sell_stock():
    rng = random.Random(104)
    seen = set()
    cases = []

    def add(prices):
        k = tuple(prices)
        if k in seen:
            return
        seen.add(k)
        mn = float('inf')
        best = 0
        for p in prices:
            if p < mn:
                mn = p
            elif p - mn > best:
                best = p - mn
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'prices = {json.dumps(prices)}',
            'raw_stdin': _fmt_arr_stdin(prices),
            'expected': str(best),
        })

    for e in [[7, 1, 5, 3, 6, 4], [7, 6, 4, 3, 1], [1], [0], [1, 2], [2, 1], [5, 5, 5, 5], [0, 10000], [10000, 0]]:
        add(e)

    while len(cases) < 600:
        n = rng.randint(1, 50)
        hi = rng.choice([10, 100, 10000])
        add([rng.randint(0, hi) for _ in range(n)])

    ref = """class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        mn, best = float('inf'), 0
        for p in prices:
            if p < mn: mn = p
            elif p - mn > best: best = p - mn
        return best"""
    wrong = "class Solution:\n    def maxProfit(self, prices: list[int]) -> int:\n        return 0"
    return 'best-time-to-buy-and-sell-stock', 'python', cases, ref, wrong


def build_maximum_subarray():
    rng = random.Random(105)
    seen = set()
    cases = []

    def add(nums):
        k = tuple(nums)
        if k in seen:
            return
        seen.add(k)
        cur = best = nums[0]
        for x in nums[1:]:
            cur = max(x, cur + x)
            best = max(best, cur)
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'nums = {json.dumps(nums)}',
            'raw_stdin': _fmt_arr_stdin(nums),
            'expected': str(best),
        })

    for e in [[-2, 1, -3, 4, -1, 2, 1, -5, 4], [1], [5, 4, -1, 7, 8], [-1], [-2, -1], [-5, -3, -10], [0, 0, 0], [10000, -1, 10000], [-10000, -10000]]:
        add(e)

    while len(cases) < 600:
        n = rng.randint(1, 45)
        mode = rng.random()
        if mode < 0.2:
            arr = [rng.randint(-1000, -1) for _ in range(n)]
        elif mode < 0.35:
            arr = [rng.randint(1, 1000) for _ in range(n)]
        else:
            arr = [rng.randint(-1000, 1000) for _ in range(n)]
        add(arr)

    ref = """class Solution:
    def maxSubArray(self, nums: list[int]) -> int:
        cur = best = nums[0]
        for x in nums[1:]:
            cur = max(x, cur + x)
            best = max(best, cur)
        return best"""
    wrong = "class Solution:\n    def maxSubArray(self, nums: list[int]) -> int:\n        return sum(nums)"
    return 'maximum-subarray', 'python', cases, ref, wrong


def build_reverse_linked_list():
    rng = random.Random(106)
    seen = set()
    cases = []

    def add(arr):
        k = tuple(arr)
        if k in seen:
            return
        seen.add(k)
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'head = {json.dumps(arr)}',
            'raw_stdin': _fmt_arr_stdin(arr),
            'expected': json.dumps(list(reversed(arr))),
        })

    for e in [[1, 2, 3, 4, 5], [1, 2], [3], [], [0, 0, 0], [-5000, 0, 5000], [1, -1, 2, -2]]:
        add(e)

    while len(cases) < 600:
        n = rng.randint(1, 40)
        add([rng.randint(-5000, 5000) for _ in range(n)])

    ref = """class Solution:
    def reverseList(self, head):
        prev = None
        curr = head
        while curr:
            nxt = curr.next
            curr.next = prev
            prev = curr
            curr = nxt
        return prev"""
    wrong = "class Solution:\n    def reverseList(self, head):\n        return head"
    return 'reverse-linked-list', 'python', cases, ref, wrong


def build_longest_substring():
    rng = random.Random(107)
    seen = set()
    cases = []

    def solve(s):
        last = {}
        best = left = 0
        for r, c in enumerate(s):
            if c in last and last[c] >= left:
                left = last[c] + 1
            last[c] = r
            if r - left + 1 > best:
                best = r - left + 1
        return best

    def add(s):
        if s in seen:
            return
        seen.add(s)
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f's = {json.dumps(s)}',
            'raw_stdin': s,
            'expected': str(solve(s)),
        })

    for e in ['abcabcbb', 'bbbbb', 'pwwkew', '', 'a', 'ab', 'aa', 'abcdefg', 'dvdf', 'abba', 'tmmzuxt', 'anviaj', '0123456789abc0']:
        add(e)

    alphabets = ['abc', 'abcd', 'abcdefgh', '0123456789', 'abcdefghijklmnopqrstuvwxyz']
    while len(cases) < 600:
        alpha = rng.choice(alphabets)
        n = rng.randint(1, 50)
        add(''.join(rng.choice(alpha) for _ in range(n)))

    ref = """class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        last = {}
        best = left = 0
        for r, c in enumerate(s):
            if c in last and last[c] >= left:
                left = last[c] + 1
            last[c] = r
            best = max(best, r - left + 1)
        return best"""
    wrong = "class Solution:\n    def lengthOfLongestSubstring(self, s: str) -> int:\n        return len(s)"
    return 'longest-substring-without-repeating-characters', 'python', cases, ref, wrong


def build_binary_search():
    rng = random.Random(108)
    seen = set()
    cases = []

    def add(nums, target):
        key = (tuple(nums), target)
        if key in seen:
            return
        seen.add(key)
        idx = -1
        l, r = 0, len(nums) - 1
        while l <= r:
            m = (l + r) // 2
            if nums[m] == target:
                idx = m
                break
            elif nums[m] < target:
                l = m + 1
            else:
                r = m - 1
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'nums = {json.dumps(nums)}, target = {target}',
            'raw_stdin': f"{len(nums)} {target}\n" + ' '.join(str(x) for x in nums),
            'expected': str(idx),
        })

    add([-1, 0, 3, 5, 9, 12], 9)
    add([-1, 0, 3, 5, 9, 12], 2)
    add([5], 5)
    add([5], -5)
    add([-10, -5, 0, 5, 10], -10)
    add([-10, -5, 0, 5, 10], 10)
    add([-10, -5, 0, 5, 10], -100)
    add([-10, -5, 0, 5, 10], 100)

    while len(cases) < 600:
        n = rng.randint(1, 50)
        nums = sorted(rng.sample(range(-5000, 5000), n))
        if rng.random() < 0.6:
            target = rng.choice(nums)
        else:
            target = rng.randint(-5100, 5100)
        add(nums, target)

    ref = """class Solution:
    def search(self, nums: list[int], target: int) -> int:
        l, r = 0, len(nums) - 1
        while l <= r:
            m = (l + r) // 2
            if nums[m] == target: return m
            elif nums[m] < target: l = m + 1
            else: r = m - 1
        return -1"""
    wrong = "class Solution:\n    def search(self, nums: list[int], target: int) -> int:\n        return -1"
    return 'binary-search', 'python', cases, ref, wrong


def build_climbing_stairs():
    # All 45 unique valid 32-bit-safe inputs (constraints: 1 <= n <= 45)
    cases = []
    a, b = 1, 2
    for n in range(1, 46):
        ans = 1 if n == 1 else (2 if n == 2 else None)
        if ans is None:
            a, b = b, a + b
            ans = b
        cases.append({
            'label': f'Case {n}',
            'input': f'n = {n}',
            'raw_stdin': str(n),
            'expected': str(ans),
        })

    ref = """class Solution:
    def climbStairs(self, n: int) -> int:
        if n <= 2: return n
        a, b = 1, 2
        for _ in range(3, n + 1):
            a, b = b, a + b
        return b"""
    wrong = "class Solution:\n    def climbStairs(self, n: int) -> int:\n        return n"
    return 'climbing-stairs', 'python', cases, ref, wrong


def build_3sum():
    rng = random.Random(109)
    seen = set()
    cases = []

    def solve(nums):
        a = sorted(nums)
        res = []
        n = len(a)
        for i in range(n - 2):
            if i > 0 and a[i] == a[i - 1]:
                continue
            l, r = i + 1, n - 1
            while l < r:
                s = a[i] + a[l] + a[r]
                if s == 0:
                    res.append([a[i], a[l], a[r]])
                    while l < r and a[l] == a[l + 1]:
                        l += 1
                    while l < r and a[r] == a[r - 1]:
                        r -= 1
                    l += 1
                    r -= 1
                elif s < 0:
                    l += 1
                else:
                    r -= 1
        return res

    def add(nums):
        k = tuple(nums)
        if k in seen:
            return
        seen.add(k)
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'nums = {json.dumps(nums)}',
            'raw_stdin': _fmt_arr_stdin(nums),
            'expected': json.dumps(solve(nums)),
        })

    for e in [[-1, 0, 1, 2, -1, -4], [0, 1, 1], [0, 0, 0], [0, 0, 0, 0], [-2, 0, 1, 1, 2], [-1, 0, 1], [1, 2, 3], [-5, -4, -3]]:
        add(e)

    while len(cases) < 600:
        n = rng.randint(3, 18)
        lo = rng.choice([-5, -10, -25])
        add([rng.randint(lo, -lo) for _ in range(n)])

    ref = """class Solution:
    def threeSum(self, nums: list[int]) -> list[list[int]]:
        nums.sort()
        res = []
        for i in range(len(nums) - 2):
            if i > 0 and nums[i] == nums[i - 1]: continue
            l, r = i + 1, len(nums) - 1
            while l < r:
                s = nums[i] + nums[l] + nums[r]
                if s == 0:
                    res.append([nums[i], nums[l], nums[r]])
                    while l < r and nums[l] == nums[l + 1]: l += 1
                    while l < r and nums[r] == nums[r - 1]: r -= 1
                    l += 1; r -= 1
                elif s < 0: l += 1
                else: r -= 1
        return res"""
    wrong = "class Solution:\n    def threeSum(self, nums: list[int]) -> list[list[int]]:\n        return []"
    return '3sum', 'python', cases, ref, wrong


def build_sql_department_highest():
    rng = random.Random(110)
    cases = []
    dept_names = ['IT', 'Sales', 'HR', 'Finance', 'Ops', 'R&D', 'Legal', 'Design']
    emp_names = ['Joe', 'Jim', 'Henry', 'Sam', 'Max', 'Ana', 'Mia', 'Leo', 'Kai', 'Zoe', 'Eli', 'Eva']

    # Case 1 matches default Arena schema
    default_schema = """
CREATE TABLE IF NOT EXISTS Employee (id INT PRIMARY KEY, name VARCHAR(50), salary INT, departmentId INT);
INSERT INTO Employee VALUES (1, 'Joe', 70000, 1);
INSERT INTO Employee VALUES (2, 'Jim', 90000, 1);
INSERT INTO Employee VALUES (3, 'Henry', 80000, 2);
INSERT INTO Employee VALUES (4, 'Sam', 60000, 2);
INSERT INTO Employee VALUES (5, 'Max', 90000, 1);
CREATE TABLE IF NOT EXISTS Department (id INT PRIMARY KEY, name VARCHAR(50));
INSERT INTO Department VALUES (1, 'IT');
INSERT INTO Department VALUES (2, 'Sales');
"""
    cases.append({
        'label': 'Case 1',
        'input': 'Default Employee/Department schema (2 departments, tie in IT)',
        'raw_stdin': '',
        'schema': default_schema,
        'expected': 'IT | Jim | 90000',
    })

    for i in range(2, 201):
        n_depts = rng.randint(1, 4)
        chosen_depts = rng.sample(dept_names, n_depts)
        n_emps = rng.randint(n_depts, 10)
        lines = [
            "CREATE TABLE Employee (id INT PRIMARY KEY, name VARCHAR(50), salary INT, departmentId INT);",
            "CREATE TABLE Department (id INT PRIMARY KEY, name VARCHAR(50));",
        ]
        for did, dname in enumerate(chosen_depts, 1):
            lines.append(f"INSERT INTO Department VALUES ({did}, '{dname}');")
        emps = []
        for eid in range(1, n_emps + 1):
            ename = emp_names[(eid - 1) % len(emp_names)]
            did = rng.randint(1, n_depts)
            sal = rng.randint(2, 20) * 10000
            emps.append((eid, ename, sal, did))
            lines.append(f"INSERT INTO Employee VALUES ({eid}, '{ename}', {sal}, {did});")
        # Pick top earner of dept 1 (or first dept with employees)
        by_dept = {}
        for _, en, sal, did in emps:
            by_dept.setdefault(did, []).append((en, sal))
        first_did = sorted(by_dept.keys())[0]
        top_sal = max(s for _, s in by_dept[first_did])
        top_name = [n for n, s in by_dept[first_did] if s == top_sal][0]
        cases.append({
            'label': f'Case {i}',
            'input': f'{n_depts} departments, {n_emps} employees',
            'raw_stdin': '',
            'schema': '\n'.join(lines),
            'expected': f'{chosen_depts[first_did - 1]} | {top_name} | {top_sal}',
        })

    ref = """SELECT d.name AS Department, e.name AS Employee, e.salary AS Salary
FROM Employee e
JOIN Department d ON e.departmentId = d.id
WHERE (e.departmentId, e.salary) IN (
    SELECT departmentId, MAX(salary)
    FROM Employee
    GROUP BY departmentId
);"""
    wrong = "SELECT d.name AS Department, e.name AS Employee, e.salary AS Salary FROM Employee e JOIN Department d ON e.departmentId = d.id WHERE e.salary = -1;"
    return 'department-highest-salary', 'mysql', cases, ref, wrong


def build_lru_cache():
    rng = random.Random(111)
    cases = []

    class RefLRU:
        def __init__(self, cap):
            from collections import OrderedDict
            self.cap = cap
            self.od = OrderedDict()

        def get(self, k):
            if k not in self.od:
                return -1
            self.od.move_to_end(k)
            return self.od[k]

        def put(self, k, v):
            if k in self.od:
                self.od.move_to_end(k)
            self.od[k] = v
            if len(self.od) > self.cap:
                self.od.popitem(last=False)

    def make_case(ops, vals):
        lru = None
        out = []
        for op, arg in zip(ops, vals):
            if op == 'LRUCache':
                lru = RefLRU(arg[0])
                out.append(None)
            elif op == 'put':
                lru.put(arg[0], arg[1])
                out.append(None)
            else:
                out.append(lru.get(arg[0]))
        cases.append({
            'label': f'Case {len(cases)+1}',
            'input': f'{json.dumps(ops[:6])}...',
            'raw_stdin': json.dumps(ops) + '\n' + json.dumps(vals),
            'expected': json.dumps(out),
        })

    make_case(
        ['LRUCache', 'put', 'put', 'get', 'put', 'get', 'put', 'get', 'get', 'get'],
        [[2], [1, 1], [2, 2], [1], [3, 3], [2], [4, 4], [1], [3], [4]],
    )
    make_case(
        ['LRUCache', 'put', 'put', 'get'],
        [[2], [1, 1], [2, 2], [1]],
    )
    make_case(
        ['LRUCache', 'put', 'get', 'put', 'get', 'get'],
        [[1], [2, 1], [2], [3, 2], [2], [3]],
    )
    make_case(
        ['LRUCache', 'get', 'put', 'put', 'put', 'get', 'get'],
        [[2], [5], [1, 10], [1, 20], [2, 30], [1], [2]],
    )

    while len(cases) < 600:
        cap = rng.randint(1, 10)
        key_max = max(2, cap + rng.randint(1, 5))
        n_ops = rng.randint(4, 25)
        ops = ['LRUCache']
        vals = [[cap]]
        for _ in range(n_ops):
            if rng.random() < 0.55:
                ops.append('put')
                vals.append([rng.randint(0, key_max), rng.randint(0, 1000)])
            else:
                ops.append('get')
                vals.append([rng.randint(0, key_max)])
        make_case(ops, vals)

    ref = """from collections import OrderedDict
class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.od = OrderedDict()
    def get(self, key: int) -> int:
        if key not in self.od: return -1
        self.od.move_to_end(key)
        return self.od[key]
    def put(self, key: int, value: int) -> None:
        if key in self.od: self.od.move_to_end(key)
        self.od[key] = value
        if len(self.od) > self.cap: self.od.popitem(last=False)"""
    wrong = """class LRUCache:
    def __init__(self, capacity: int): pass
    def get(self, key: int) -> int: return -1
    def put(self, key: int, value: int) -> None: pass"""
    return 'lru-cache-lld', 'python', cases, ref, wrong


BUILDERS = [
    build_majority_element,
    build_two_sum,
    build_valid_parentheses,
    build_buy_sell_stock,
    build_maximum_subarray,
    build_reverse_linked_list,
    build_longest_substring,
    build_binary_search,
    build_climbing_stairs,
    build_3sum,
    build_sql_department_highest,
    build_lru_cache,
]


def main():
    total_cases = 0
    total_bytes = 0
    all_ok = True
    t_start = time.time()

    for fn in BUILDERS:
        slug, lang, cases, ref, wrong = fn()
        sz = _save_suite(slug, cases)
        total_cases += len(cases)
        total_bytes += sz

        t0 = time.time()
        pos = execute_code(lang, ref, test_cases=cases, code_mode='leetcode', timeout=20)
        neg = execute_code(lang, wrong, test_cases=cases[:20], code_mode='leetcode', timeout=10)
        ms = int((time.time() - t0) * 1000)

        ok = pos['all_passed'] and (not neg['all_passed'])
        if not ok:
            all_ok = False
        status = 'PASS' if ok else 'FAIL'
        print(f"[{status}] {slug:<46} {pos['passed_count']:>3}/{len(cases):<3} | neg={neg['verdict']:<12} | {sz/1024:>5.1f}KB gz | {ms:>4}ms")
        if not ok:
            print('   ERR:', pos.get('verdict'), pos.get('stderr'), pos.get('results')[:2] if pos.get('results') else '')

    print(f"\nCurated total: {len(BUILDERS)} problems, {total_cases} unique verified cases, {total_bytes/1024:.1f} KB gzipped, {time.time()-t_start:.2f}s")
    if not all_ok:
        sys.exit(1)


if __name__ == '__main__':
    main()
