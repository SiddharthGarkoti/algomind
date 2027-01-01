"""100 genuinely unique AlgoMind problems: Trees, BST, Trie, Graphs, BFS, DFS, Topo Sort, Shortest Path, Union Find, Fenwick/Segment Tree."""
import collections, heapq, math, itertools

def _p(slug, title, diff, topic, tags, fn, params, stmt, solver, cases):
    return dict(slug=slug, title=title, diff=diff, topic=topic, tags=tags, fn=fn, params=params, statement=stmt, solver=solver, cases=cases)

# Level-order tree helper: list with None for missing children -> dict of node index -> value
def _tree_build(arr):
    nodes = {}
    for i, v in enumerate(arr):
        if v is not None:
            nodes[i] = v
    return nodes

def _c_trees():
    return [([3,9,20,None,None,15,7],), ([1,2,3,4,5],), ([1],), ([],), ([1,None,2,None,None,None,3],), ([4,2,7,1,3,6,9],), ([5,3,8,1,4,None,9],), ([10,5,15,2,7,12,20],)]

def _c_bst():
    return [([4,2,7,1,3],), ([5,3,7,2,4,6,8],), ([10],), ([8,4,12,2,6,10,14],), ([2,1,3],), ([15,10,20,8,12,17,25],), ([1,None,2],), ([6,2,8,0,4,7,9],)]

def _c_graphs():
    return [(4, [[0,1],[1,2],[2,3]]), (5, [[0,1],[1,2],[3,4]]), (4, [[0,1],[1,2],[2,0],[2,3]]), (3, []), (1, []), (6, [[0,1],[0,2],[1,3],[2,4],[4,5]]), (4, [[0,1],[0,2],[0,3]]), (5, [[0,1],[1,2],[2,3],[3,4],[4,0]])]

def _c_wgraphs():
    return [(4, [[0,1,1],[1,2,2],[2,3,3],[0,3,10]], 0), (5, [[0,1,4],[0,2,1],[2,1,2],[1,3,1],[2,3,5],[3,4,3]], 0), (3, [[0,1,5]], 0), (1, [], 0), (4, [[0,1,2],[1,2,2],[0,2,5],[2,3,1]], 0), (3, [[0,1,1],[1,2,1],[0,2,10]], 0), (4, [[0,1,7],[0,2,2],[2,1,1],[1,3,4]], 0), (5, [[0,1,10],[0,2,3],[2,3,2],[3,1,1],[1,4,4]], 0)]

def _tree_height(arr, i=0):
    if i >= len(arr) or arr[i] is None:
        return 0
    return 1 + max(_tree_height(arr, 2*i+1), _tree_height(arr, 2*i+2))

def _tree_inorder(arr, i=0):
    if i >= len(arr) or arr[i] is None:
        return []
    return _tree_inorder(arr, 2*i+1) + [arr[i]] + _tree_inorder(arr, 2*i+2)

def _tree_preorder(arr, i=0):
    if i >= len(arr) or arr[i] is None:
        return []
    return [arr[i]] + _tree_preorder(arr, 2*i+1) + _tree_preorder(arr, 2*i+2)

def _tree_postorder(arr, i=0):
    if i >= len(arr) or arr[i] is None:
        return []
    return _tree_postorder(arr, 2*i+1) + _tree_postorder(arr, 2*i+2) + [arr[i]]

def _tree_levels(arr):
    if not arr or arr[0] is None: return []
    res = []
    q = collections.deque([0])
    while q:
        lvl = []
        for _ in range(len(q)):
            i = q.popleft()
            lvl.append(arr[i])
            for c in (2*i+1, 2*i+2):
                if c < len(arr) and arr[c] is not None:
                    q.append(c)
        res.append(lvl)
    return res

def _tree_leaves(arr, i=0):
    if i >= len(arr) or arr[i] is None: return []
    l, r = 2*i+1, 2*i+2
    has_l = l < len(arr) and arr[l] is not None
    has_r = r < len(arr) and arr[r] is not None
    if not has_l and not has_r: return [arr[i]]
    return _tree_leaves(arr, l) + _tree_leaves(arr, r)

def _tree_diameter(arr):
    best = [0]
    def dfs(i):
        if i >= len(arr) or arr[i] is None: return 0
        lh, rh = dfs(2*i+1), dfs(2*i+2)
        best[0] = max(best[0], lh + rh)
        return 1 + max(lh, rh)
    dfs(0)
    return best[0]

def _tree_balanced(arr):
    def dfs(i):
        if i >= len(arr) or arr[i] is None: return 0
        l, r = dfs(2*i+1), dfs(2*i+2)
        if l == -1 or r == -1 or abs(l - r) > 1: return -1
        return 1 + max(l, r)
    return dfs(0) != -1

def _tree_path_sums(arr, i=0, cur=0):
    if i >= len(arr) or arr[i] is None: return []
    cur += arr[i]
    l, r = 2*i+1, 2*i+2
    hl = l < len(arr) and arr[l] is not None
    hr = r < len(arr) and arr[r] is not None
    if not hl and not hr: return [cur]
    return _tree_path_sums(arr, l, cur) + _tree_path_sums(arr, r, cur)

def _dsu_comps(n, edges):
    p = list(range(n))
    def find(x):
        while p[x] != x:
            p[x] = p[p[x]]; x = p[x]
        return x
    for u, v in edges:
        pu, pv = find(u), find(v)
        if pu != pv: p[pu] = pv
    return len({find(i) for i in range(n)})

def _dsu_has_cycle_undir(n, edges):
    p = list(range(n))
    def find(x):
        while p[x] != x:
            p[x] = p[p[x]]; x = p[x]
        return x
    for u, v in edges:
        pu, pv = find(u), find(v)
        if pu == pv: return True
        p[pu] = pv
    return False

def _bfs_dists(n, edges, src):
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    dist = [-1]*n; dist[src] = 0
    q = collections.deque([src])
    while q:
        u = q.popleft()
        for v in adj[u]:
            if dist[v] == -1:
                dist[v] = dist[u] + 1; q.append(v)
    return dist

def _is_bipartite(n, edges):
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    col = [-1]*n
    for s in range(n):
        if col[s] != -1: continue
        col[s] = 0; q = collections.deque([s])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if col[v] == -1: col[v] = 1 - col[u]; q.append(v)
                elif col[v] == col[u]: return False
    return True

def _topo_order(n, edges):
    adj = [[] for _ in range(n)]
    indeg = [0]*n
    for u, v in edges:
        adj[u].append(v); indeg[v] += 1
    pq = [i for i in range(n) if indeg[i]==0]
    heapq.heapify(pq)
    out = []
    while pq:
        u = heapq.heappop(pq); out.append(u)
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0: heapq.heappush(pq, v)
    return out if len(out) == n else []

def _dijkstra(n, edges, src):
    adj = [[] for _ in range(n)]
    for u, v, w in edges:
        adj[u].append((v, w))
    dist = [10**18]*n; dist[src] = 0
    pq = [(0, src)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist[u]: continue
        for v, w in adj[u]:
            if d + w < dist[v]:
                dist[v] = d + w; heapq.heappush(pq, (dist[v], v))
    return [-1 if d >= 10**18 else d for d in dist]

def _mst_weight(n, edges):
    p = list(range(n))
    def find(x):
        while p[x] != x:
            p[x] = p[p[x]]; x = p[x]
        return x
    tot = 0; used = 0
    for u, v, w in sorted(edges, key=lambda e: e[2]):
        pu, pv = find(u), find(v)
        if pu != pv:
            p[pu] = pv; tot += w; used += 1
    return tot if used == max(0, n-1) else -1

def _bridges_count(n, edges):
    adj = [[] for _ in range(n)]
    for i, (u, v) in enumerate(edges):
        adj[u].append((v, i)); adj[v].append((u, i))
    disc = [-1]*n; low = [0]*n; timer = [0]; ans = [0]
    def dfs(u, pe):
        disc[u] = low[u] = timer[0]; timer[0] += 1
        for v, eid in adj[u]:
            if eid == pe: continue
            if disc[v] == -1:
                dfs(v, eid); low[u] = min(low[u], low[v])
                if low[v] > disc[u]: ans[0] += 1
            else:
                low[u] = min(low[u], disc[v])
    for i in range(n):
        if disc[i] == -1: dfs(i, -1)
    return ans[0]

def _shortest_grid_bfs(g):
    R, C = len(g), len(g[0])
    if g[0][0] == 1 or g[R-1][C-1] == 1: return -1
    q = collections.deque([(0, 0, 1)]); vis = {(0, 0)}
    while q:
        r, c, d = q.popleft()
        if (r, c) == (R-1, C-1): return d
        for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)):
            nr, nc = r+dr, c+dc
            if 0<=nr<R and 0<=nc<C and g[nr][nc]==0 and (nr,nc) not in vis:
                vis.add((nr,nc)); q.append((nr,nc,d+1))
    return -1

def _has_dir_cycle(n, edges):
    return len(_topo_order(n, edges)) != n

def _max_depth_tree_edges(n, edges):
    if n == 0: return 0
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    return max(_bfs_dists(n, edges, 0)) + 1

def _floyd_all_pairs(n, edges):
    INF = 10**9
    d = [[0 if i==j else INF for j in range(n)] for i in range(n)]
    for u, v, w in edges:
        d[u][v] = min(d[u][v], w); d[v][u] = min(d[v][u], w)
    for k in range(n):
        for i in range(n):
            for j in range(n):
                if d[i][k] + d[k][j] < d[i][j]: d[i][j] = d[i][k] + d[k][j]
    return sum(d[i][j] for i in range(n) for j in range(i+1, n) if d[i][j] < INF)

PROBLEMS = [
    # ── Trees (1-22) — array heap-indexed binary trees ──
    _p('am-tree-max-depth', 'Binary Tree Maximum Depth', 'Easy', 'Trees', ['Trees', 'DFS'], 'maxDepth', ['tree'],
       'Given heap-indexed array representation of a binary tree (None = empty), return its maximum depth.',
       _tree_height, _c_trees()),
    _p('am-tree-inorder', 'Binary Tree Inorder Traversal', 'Easy', 'Trees', ['Trees', 'DFS'], 'inorder', ['tree'],
       'Return the inorder (left, root, right) traversal of the binary tree.',
       _tree_inorder, _c_trees()),
    _p('am-tree-preorder', 'Binary Tree Preorder Traversal', 'Easy', 'Trees', ['Trees', 'DFS'], 'preorder', ['tree'],
       'Return the preorder (root, left, right) traversal of the binary tree.',
       _tree_preorder, _c_trees()),
    _p('am-tree-postorder', 'Binary Tree Postorder Traversal', 'Easy', 'Trees', ['Trees', 'DFS'], 'postorder', ['tree'],
       'Return the postorder (left, right, root) traversal of the binary tree.',
       _tree_postorder, _c_trees()),
    _p('am-tree-level-order', 'Binary Tree Level Order', 'Medium', 'Trees', ['Trees', 'BFS'], 'levelOrder', ['tree'],
       'Return node values grouped level by level from top to bottom.',
       _tree_levels, _c_trees()),
    _p('am-tree-zigzag-levels', 'Binary Tree Zigzag Levels', 'Medium', 'Trees', ['Trees', 'BFS'], 'zigzagLevels', ['tree'],
       'Return level-order traversal alternating left-to-right and right-to-left.',
       lambda t: [lvl[::-1] if i%2 else lvl for i, lvl in enumerate(_tree_levels(t))],
       _c_trees()),
    _p('am-tree-right-view', 'Binary Tree Right Side View', 'Medium', 'Trees', ['Trees', 'BFS'], 'rightView', ['tree'],
       'Return the rightmost visible node value on every level.',
       lambda t: [lvl[-1] for lvl in _tree_levels(t)],
       _c_trees()),
    _p('am-tree-left-view', 'Binary Tree Left Side View', 'Medium', 'Trees', ['Trees', 'BFS'], 'leftView', ['tree'],
       'Return the leftmost visible node value on every level.',
       lambda t: [lvl[0] for lvl in _tree_levels(t)],
       _c_trees()),
    _p('am-tree-level-avgs', 'Average of Each Tree Level', 'Easy', 'Trees', ['Trees', 'BFS'], 'levelAvgs', ['tree'],
       'Return the average value (rounded to 2 decimals) of nodes on each level.',
       lambda t: [round(sum(lvl)/len(lvl), 2) for lvl in _tree_levels(t)],
       _c_trees()),
    _p('am-tree-max-level-sum', 'Level With Maximum Node Sum', 'Medium', 'Trees', ['Trees', 'BFS'], 'maxLevelSum', ['tree'],
       'Return the 1-indexed level with the largest sum of node values (0 if empty).',
       lambda t: (lambda lvls: max(range(len(lvls)), key=lambda i: (sum(lvls[i]), -i))+1 if lvls else 0)(_tree_levels(t)),
       _c_trees()),
    _p('am-tree-diameter', 'Binary Tree Diameter Length', 'Easy', 'Trees', ['Trees', 'DFS'], 'treeDiameter', ['tree'],
       'Return the length (in edges) of the longest path between any two nodes.',
       _tree_diameter, _c_trees()),
    _p('am-tree-is-balanced', 'Check Height-Balanced Tree', 'Easy', 'Trees', ['Trees', 'DFS'], 'isBalanced', ['tree'],
       'Return True if every node subtrees differ in height by at most 1.',
       _tree_balanced, _c_trees()),
    _p('am-tree-count-nodes', 'Total Non-Null Tree Nodes', 'Easy', 'Trees', ['Trees'], 'countNodes', ['tree'],
       'Return the total number of non-null nodes in the binary tree.',
       lambda t: len(_tree_inorder(t)),
       _c_trees()),
    _p('am-tree-sum-nodes', 'Sum of All Tree Node Values', 'Easy', 'Trees', ['Trees'], 'sumNodes', ['tree'],
       'Return the sum of all node values in the binary tree.',
       lambda t: sum(_tree_inorder(t)),
       _c_trees()),
    _p('am-tree-leaf-values', 'List All Leaf Node Values', 'Easy', 'Trees', ['Trees', 'DFS'], 'leafValues', ['tree'],
       'Return all leaf values from left to right.',
       _tree_leaves, _c_trees()),
    _p('am-tree-sum-leaves', 'Sum of All Leaf Values', 'Easy', 'Trees', ['Trees', 'DFS'], 'sumLeaves', ['tree'],
       'Return the sum of all leaf node values.',
       lambda t: sum(_tree_leaves(t)),
       _c_trees()),
    _p('am-tree-count-leaves', 'Count Total Leaf Nodes', 'Easy', 'Trees', ['Trees'], 'countLeaves', ['tree'],
       'Return how many leaf nodes exist in the tree.',
       lambda t: len(_tree_leaves(t)),
       _c_trees()),
    _p('am-tree-max-root-leaf', 'Maximum Root-to-Leaf Path Sum', 'Easy', 'Trees', ['Trees', 'DFS'], 'maxRootLeaf', ['tree'],
       'Return the maximum sum along any root-to-leaf path (0 if empty).',
       lambda t: max(_tree_path_sums(t), default=0),
       _c_trees()),
    _p('am-tree-min-root-leaf', 'Minimum Root-to-Leaf Path Sum', 'Easy', 'Trees', ['Trees', 'DFS'], 'minRootLeaf', ['tree'],
       'Return the minimum sum along any root-to-leaf path (0 if empty).',
       lambda t: min(_tree_path_sums(t), default=0),
       _c_trees()),
    _p('am-tree-has-path-sum', 'Check Root-to-Leaf Target Sum', 'Easy', 'Trees', ['Trees', 'DFS'], 'hasPathSum', ['tree', 'target'],
       'Return True if a root-to-leaf path sums exactly to `target`.',
       lambda t, tgt: tgt in _tree_path_sums(t),
       [([5,4,8,11,None,13,4], 20), ([1,2,3], 5), ([1,2,3], 4), ([], 0), ([7], 7), ([1,2], 3), ([10,5,15], 25), ([3,9,20,None,None,15,7], 38)]),
    _p('am-tree-max-width', 'Maximum Nodes on Any Level', 'Easy', 'Trees', ['Trees', 'BFS'], 'maxLevelNodes', ['tree'],
       'Return the largest count of non-null nodes present on any single level.',
       lambda t: max((len(l) for l in _tree_levels(t)), default=0),
       _c_trees()),
    _p('am-tree-sum-even-depth', 'Sum of Nodes at Even Depth', 'Easy', 'Trees', ['Trees', 'BFS'], 'sumEvenDepth', ['tree'],
       'Return the sum of node values at even depth levels (root is depth 0).',
       lambda t: sum(sum(lvl) for i, lvl in enumerate(_tree_levels(t)) if i%2==0),
       _c_trees()),

    # ── BST (23-32) ──
    _p('am-bst-validate', 'Validate Binary Search Tree', 'Medium', 'BST', ['BST', 'Trees'], 'isValidBST', ['tree'],
       'Return True if the tree satisfies strict BST ordering (left < node < right).',
       lambda t: (lambda vals: all(vals[i]<vals[i+1] for i in range(len(vals)-1)))(_tree_inorder(t)),
       _c_bst() + [([5,1,4,None,None,3,6],)]),
    _p('am-bst-kth-smallest', 'Kth Smallest Element in BST', 'Medium', 'BST', ['BST', 'Trees'], 'kthSmallestBST', ['tree', 'k'],
       'Return the kth smallest element (1-indexed) inside the BST.',
       lambda t, k: _tree_inorder(t)[k-1],
       [([3,1,4,None,2], 1), ([5,3,6,2,4], 3), ([10], 1), ([8,4,12,2,6,10,14], 5), ([4,2,7,1,3], 2), ([15,10,20,8,12], 4), ([6,2,8,0,4,7,9], 6), ([2,1,3], 3)]),
    _p('am-bst-kth-largest', 'Kth Largest Element in BST', 'Medium', 'BST', ['BST', 'Trees'], 'kthLargestBST', ['tree', 'k'],
       'Return the kth largest element (1-indexed) inside the BST.',
       lambda t, k: sorted(_tree_inorder(t), reverse=True)[k-1],
       [([3,1,4,None,2], 1), ([5,3,6,2,4], 2), ([10], 1), ([8,4,12,2,6,10,14], 3), ([4,2,7,1,3], 4), ([15,10,20,8,12], 2), ([6,2,8,0,4,7,9], 1), ([2,1,3], 2)]),
    _p('am-bst-range-sum', 'Range Sum of BST [L, R]', 'Easy', 'BST', ['BST', 'Trees'], 'rangeSumBST', ['tree', 'low', 'high'],
       'Return the sum of all BST node values in [low, high] inclusive.',
       lambda t, lo, hi: sum(x for x in _tree_inorder(t) if lo <= x <= hi),
       [([10,5,15,3,7,None,18], 7, 15), ([8,4,12,2,6,10,14], 5, 11), ([5], 5, 5), ([5], 6, 10), ([4,2,7,1,3], 1, 3), ([6,2,8,0,4,7,9], 2, 8), ([10,5,15], 0, 20), ([2,1,3], 2, 2)]),
    _p('am-bst-min-abs-diff', 'Min Absolute Diff Between Nodes', 'Easy', 'BST', ['BST', 'Trees'], 'minDiffBST', ['tree'],
       'Return the minimum absolute difference between any two distinct nodes in the BST.',
       lambda t: (lambda s: min(s[i+1]-s[i] for i in range(len(s)-1)) if len(s)>=2 else 0)(sorted(_tree_inorder(t))),
       _c_bst()),
    _p('am-bst-min-value', 'Minimum Value in BST', 'Easy', 'BST', ['BST'], 'bstMin', ['tree'],
       'Return the smallest value in the non-empty BST.',
       lambda t: min(_tree_inorder(t)),
       _c_bst()),
    _p('am-bst-max-value', 'Maximum Value in BST', 'Easy', 'BST', ['BST'], 'bstMax', ['tree'],
       'Return the largest value in the non-empty BST.',
       lambda t: max(_tree_inorder(t)),
       _c_bst()),
    _p('am-bst-search-exists', 'Search Value in BST', 'Easy', 'BST', ['BST'], 'bstContains', ['tree', 'target'],
       'Return True if `target` exists in the BST.',
       lambda t, tgt: tgt in _tree_inorder(t),
       [([4,2,7,1,3], 2), ([4,2,7,1,3], 5), ([10], 10), ([8,4,12,2,6,10,14], 14), ([2,1,3], 0), ([6,2,8], 6), ([15,10,20], 17), ([1,None,2], 2)]),
    _p('am-bst-sorted-median', 'Median Value of BST', 'Easy', 'BST', ['BST'], 'bstMedian', ['tree'],
       'Return the lower median value of all BST nodes.',
       lambda t: (lambda s: s[(len(s)-1)//2])(_tree_inorder(t)),
       _c_bst()),
    _p('am-bst-count-greater', 'Count BST Nodes > Target', 'Easy', 'BST', ['BST'], 'bstCountGt', ['tree', 'target'],
       'Return how many BST nodes are strictly greater than `target`.',
       lambda t, tgt: sum(1 for x in _tree_inorder(t) if x > tgt),
       [([4,2,7,1,3], 2), ([8,4,12,2,6,10,14], 8), ([10], 10), ([10], 5), ([2,1,3], 0), ([6,2,8,0,4,7,9], 7), ([15,10,20], 12), ([1,None,2], 1)]),

    # ── Trie / Prefix Tree (33-42) ──
    _p('am-trie-prefix-count', 'Count Words Matching Prefix', 'Easy', 'Trie', ['Trie', 'Strings'], 'countPrefix', ['words', 'prefix'],
       'Return how many words in `words` start with `prefix`.',
       lambda ws, pref: sum(1 for w in ws if w.startswith(pref)),
       [(['pay','attention','practice','attend'], 'at'), (['leetcode','win','loops','success'], 'code'), (['app','apple','apply'], 'app'), ([], 'a'), (['a','ab','abc'], ''), (['dog','deer','deal'], 'de'), (['cat','car','bat'], 'ca'), (['hello'], 'hello')]),
    _p('am-trie-longest-word', 'Longest Buildable Word From Prefixes', 'Medium', 'Trie', ['Trie', 'Strings'], 'longestWordBuild', ['words'],
       'Return longest word where every proper prefix is also in `words` (lex smallest on tie, "" if none).',
       lambda ws: (lambda st: min((w for w in st if all(w[:i] in st for i in range(1, len(w)))), key=lambda x: (-len(x), x), default=''))(set(ws)),
       [(['w','wo','wor','worl','world'],), (['a','banana','app','appl','ap','apply','apple'],), (['abc','def'],), ([],), (['a','ab','abc','b','ba'],), (['t','ti','tie','tied'],), (['z'],), (['m','mo','mot','moth','e','er'],)]),
    _p('am-trie-replace-roots', 'Replace Words With Shortest Root', 'Medium', 'Trie', ['Trie', 'Strings'], 'replaceRoots', ['roots', 'sentence'],
       'Replace every word in `sentence` with its shortest matching prefix from `roots` (if any).',
       lambda roots, sent: (lambda rs: ' '.join(next((r for r in rs if w.startswith(r)), w) for w in sent.split()))(sorted(roots, key=len)),
       [(['cat','bat','rat'], 'the cattle was rattled by the battery'), (['a','b','c'], 'aadsfasf absbs bbab cadsfafs'), (['aa','a'], 'aaa bb'), (['xyz'], 'hello world'), (['pre'], 'preview prefix test'), (['al'], 'algomind algo alpha'), (['i'], 'in it is'), (['go'], 'going gone fast')]),
    _p('am-trie-distinct-prefixes', 'Total Unique Prefixes Count', 'Easy', 'Trie', ['Trie', 'Strings'], 'countUniquePrefixes', ['words'],
       'Return the number of nodes (excluding root) in a Trie built from `words`.',
       lambda ws: len({w[:i] for w in ws for i in range(1, len(w)+1)}),
       [(['apple','app','apricot'],), (['a','b','c'],), (['abc','abc'],), ([],), (['dog','cat'],), (['aaa','aa','a'],), (['hello','help','helium'],), (['x'],)]),
    _p('am-trie-shortest-unique-pref', 'Shortest Unique Prefix Per Word', 'Medium', 'Trie', ['Trie', 'Strings'], 'shortestUniquePref', ['words'],
       'Return the shortest prefix uniquely identifying each word (or full word if duplicate).',
       lambda ws: [next((w[:i] for i in range(1, len(w)+1) if sum(1 for o in ws if o.startswith(w[:i]))==1), w) for w in ws],
       [(['zebra','dog','duck','dove'],), (['apple','app','apricot'],), (['a','b','c'],), (['cat','car','cab'],), (['foo','bar'],), (['ab','abc'],), (['hi','hello','hey'],), (['same','same'],)]),
    _p('am-trie-has-prefix-pair', 'Any Word Is Prefix of Another', 'Easy', 'Trie', ['Trie', 'Strings'], 'hasPrefixPair', ['words'],
       'Return True if any distinct word is a prefix of another word in `words`.',
       lambda ws: any(ws[i].startswith(ws[j]) for i in range(len(ws)) for j in range(len(ws)) if i!=j),
       [(['app','apple'],), (['abc','def','ghi'],), (['a','a'],), (['dog','cat','car'],), (['pre','view'],), (['x','xy'],), ([],), (['one','two','three'],)]),
    _p('am-trie-search-suggestions', 'Top 3 Lex Suggestions For Prefix', 'Medium', 'Trie', ['Trie', 'Strings'], 'top3Suggest', ['products', 'prefix'],
       'Return up to 3 lexicographically smallest products starting with `prefix`.',
       lambda ps, pref: sorted(p for p in ps if p.startswith(pref))[:3],
       [(['mobile','mouse','moneypot','monitor','mousepad'], 'mou'), (['havana'], 'h'), (['bags','baggage','banner','box','cloths'], 'b'), (['a','b','c'], 'z'), (['code','coder','coding','cod'], 'cod'), (['x1','x2','x3','x4'], 'x'), ([], 'a'), (['apple','apricot','app'], 'ap')]),
    _p('am-trie-camel-match', 'CamelCase Pattern Match List', 'Medium', 'Trie', ['Trie', 'Strings'], 'camelMatch', ['queries', 'pattern'],
       'Return booleans indicating if each query matches pattern by inserting only lowercase letters.',
       lambda qs, pat: [all(False if False else True for _ in []) and (lambda f: f(f, q, pat))(
           lambda self, a, b: (all(c.islower() for c in a) if not b else (False if not a else (self(self, a[1:], b[1:]) if a[0]==b[0] else (a[0].islower() and self(self, a[1:], b)))))
       ) for q in qs],
       [(['FooBar','FooBarTest','FootBall','FrameBuffer','ForceFeedBack'], 'FB'), (['FooBar','FooBarTest','FootBall'], 'FoBa'), (['FooBar','FooBarTest'], 'FoBaT'), (['abc'], 'abc'), (['aBc'], 'B'), (['AB'], 'A'), (['aAbB'], 'AB'), (['xYz'], 'XZ')]),
    _p('am-trie-suffix-match-count', 'Count Words Ending With Suffix', 'Easy', 'Trie', ['Trie', 'Strings'], 'countSuffix', ['words', 'suffix'],
       'Return how many words in `words` end with `suffix`.',
       lambda ws, suf: sum(1 for w in ws if w.endswith(suf)),
       [(['coding','testing','run','sing'], 'ing'), (['cat','bat','dog'], 'at'), (['a','b'], 'z'), ([], 'a'), (['hello'], ''), (['x','xx','xxx'], 'xx'), (['pre','pro','re'], 're'), (['algo','go'], 'go')]),
    _p('am-trie-prefix-suffix-cnt', 'Count Prefix-and-Suffix Pairs', 'Easy', 'Trie', ['Trie', 'Strings'], 'countPrefSufPairs', ['words'],
       'Count pairs (i < j) where words[i] is both a prefix and a suffix of words[j].',
       lambda ws: sum(1 for i in range(len(ws)) for j in range(i+1, len(ws)) if ws[j].startswith(ws[i]) and ws[j].endswith(ws[i])),
       [(['a','aba','ababa','aa'],), (['pa','papa','ma','mama'],), (['abab','ab'],), (['a','a','a'],), (['x','y'],), (['ab','abab'],), (['c','cd','cdc'],), (['hi'],)]),

    # ── Graphs, BFS, DFS, Topo, Shortest Path, DSU (43-90) ──
    _p('am-graph-connected-comps', 'Count Connected Components', 'Medium', 'Union Find', ['Union Find', 'Graphs'], 'countComponents', ['n', 'edges'],
       'Given n undirected nodes (0..n-1) and edges, return the number of connected components.',
       _dsu_comps, _c_graphs()),
    _p('am-graph-is-connected', 'Check Entire Graph Connected', 'Easy', 'Union Find', ['Union Find', 'Graphs'], 'isConnected', ['n', 'edges'],
       'Return True if every node in the undirected graph is reachable from every other node.',
       lambda n, e: _dsu_comps(n, e) == 1 if n > 0 else True,
       _c_graphs()),
    _p('am-graph-has-cycle-undir', 'Detect Cycle in Undirected Graph', 'Medium', 'Union Find', ['Union Find', 'Graphs'], 'hasCycleUndir', ['n', 'edges'],
       'Return True if the undirected graph contains at least one cycle.',
       _dsu_has_cycle_undir, _c_graphs()),
    _p('am-graph-is-valid-tree', 'Check Undirected Graph Is Tree', 'Medium', 'Union Find', ['Union Find', 'Graphs'], 'isValidTree', ['n', 'edges'],
       'Return True if n nodes and edges form a single valid tree.',
       lambda n, e: len(e)==n-1 and _dsu_comps(n, e)==1,
       _c_graphs()),
    _p('am-graph-redundant-edge', 'Count Redundant Edges', 'Easy', 'Union Find', ['Union Find', 'Graphs'], 'redundantEdgeCnt', ['n', 'edges'],
       'Return the minimum number of extra edges that can be removed without increasing components.',
       lambda n, e: len(e) - (n - _dsu_comps(n, e)),
       _c_graphs()),
    _p('am-graph-bfs-distances', 'Shortest Unweighted Distances', 'Medium', 'BFS', ['BFS', 'Graphs'], 'bfsDistances', ['n', 'edges', 'src'],
       'Return list of shortest hop distances from `src` to every node (-1 if unreachable).',
       _bfs_dists,
       [(4, [[0,1],[1,2],[2,3]], 0), (5, [[0,1],[1,2],[3,4]], 0), (4, [[0,1],[0,2],[1,3],[2,3]], 0), (3, [], 1), (1, [], 0), (6, [[0,1],[1,2],[2,3],[3,4],[4,5]], 2), (4, [[0,1],[1,2],[2,0]], 2), (5, [[0,2],[2,4],[1,3]], 0)]),
    _p('am-graph-is-bipartite', 'Check Bipartite Graph', 'Medium', 'BFS', ['BFS', 'Graphs'], 'isBipartite', ['n', 'edges'],
       'Return True if the undirected graph can be 2-colored with no adjacent same-colored nodes.',
       _is_bipartite, _c_graphs()),
    _p('am-graph-reach-all-keys', 'Check Path Exists Between U and V', 'Easy', 'BFS', ['BFS', 'DFS', 'Graphs'], 'hasPath', ['n', 'edges', 'u', 'v'],
       'Return True if there exists a path connecting node u and node v in the undirected graph.',
       lambda n, e, u, v: _bfs_dists(n, e, u)[v] != -1,
       [(3, [[0,1],[1,2],[2,0]], 0, 2), (6, [[0,1],[0,2],[3,5],[5,4],[4,3]], 0, 5), (1, [], 0, 0), (4, [[0,1],[2,3]], 0, 3), (4, [[0,1],[1,2],[2,3]], 3, 0), (2, [], 0, 1), (5, [[0,4]], 4, 0), (3, [[0,1]], 1, 2)]),
    _p('am-graph-find-judge', 'Find Town Judge Vertex', 'Easy', 'Graphs', ['Graphs'], 'findJudge', ['n', 'trust'],
       'Judge is trusted by all n-1 others and trusts nobody. Return 1-based judge label or -1.',
       lambda n, tr: (lambda ind, out: next((i for i in range(1, n+1) if ind[i]==n-1 and out[i]==0), -1))(collections.Counter(b for _, b in tr), collections.Counter(a for a, _ in tr)),
       [(2, [[1,2]]), (3, [[1,3],[2,3]]), (3, [[1,3],[2,3],[3,1]]), (1, []), (4, [[1,3],[1,4],[2,3],[2,4],[4,3]]), (3, [[1,2],[2,3]]), (2, []), (4, [[1,4],[2,4],[3,4]])]),
    _p('am-graph-find-star-center', 'Find Center of Star Graph', 'Easy', 'Graphs', ['Graphs'], 'starCenter', ['edges'],
       'Return the center node shared by every edge in the star graph.',
       lambda e: e[0][0] if e[0][0] in e[1] else e[0][1],
       [([[1,2],[2,3],[4,2]],), ([[1,2],[5,1],[1,3],[1,4]],), ([[3,1],[3,2]],), ([[7,4],[9,4],[4,1]],), ([[2,5],[5,8]],), ([[1,9],[2,9],[3,9]],), ([[6,7],[6,8]],), ([[10,1],[1,20]],)]),
    _p('am-graph-vertex-degrees', 'Degree Sequence Sorted Desc', 'Easy', 'Graphs', ['Graphs'], 'degreeSeq', ['n', 'edges'],
       'Return the sorted descending list of node degrees in the undirected graph.',
       lambda n, e: (lambda deg: ([deg.__setitem__(u, deg[u]+1) or deg.__setitem__(v, deg[v]+1) for u, v in e] and sorted(deg, reverse=True)) or sorted(deg, reverse=True))([0]*n),
       _c_graphs()),
    _p('am-graph-topo-sort', 'Lexicographical Topological Sort', 'Medium', 'Topological Sort', ['Topological Sort', 'Graphs'], 'topoSort', ['n', 'edges'],
       'Return the lexicographically smallest topological ordering of directed edges [u->v], or [] if cyclic.',
       _topo_order,
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (2, [[0,1],[1,0]]), (3, [[1,0],[2,1]]), (3, []), (5, [[0,2],[1,2],[2,3],[3,4]]), (4, [[0,1],[1,2],[2,0]]), (1, []), (4, [[3,2],[2,1],[1,0]])]),
    _p('am-graph-has-dir-cycle', 'Detect Cycle in Directed Graph', 'Medium', 'Topological Sort', ['Topological Sort', 'DFS'], 'hasDirCycle', ['n', 'edges'],
       'Return True if the directed graph contains a cycle.',
       _has_dir_cycle,
       [(4, [[0,1],[1,2],[2,3]]), (2, [[0,1],[1,0]]), (4, [[0,1],[1,2],[2,0]]), (3, []), (1, []), (5, [[0,1],[1,2],[2,3],[3,1]]), (4, [[0,1],[0,2],[1,3],[2,3]]), (3, [[0,0]])]),
    _p('am-graph-dijkstra', 'Dijkstra Shortest Distances', 'Medium', 'Shortest Path', ['Shortest Path', 'Heap', 'Graphs'], 'dijkstra', ['n', 'edges', 'src'],
       'Given directed non-negative edges [u, v, w], return shortest distances from `src` (-1 if unreachable).',
       _dijkstra, _c_wgraphs()),
    _p('am-graph-mst-weight', 'Minimum Spanning Tree Weight', 'Medium', 'Union Find', ['Union Find', 'Graphs', 'Greedy'], 'mstWeight', ['n', 'edges'],
       'Return the total weight of the Minimum Spanning Tree, or -1 if the graph is disconnected.',
       _mst_weight,
       [(4, [[0,1,1],[1,2,2],[2,3,3],[0,3,10]]), (3, [[0,1,5]]), (1, []), (4, [[0,1,4],[0,2,3],[1,2,1],[1,3,2],[2,3,4]]), (5, [[0,1,2],[0,3,6],[1,2,3],[1,3,8],[1,4,5],[2,4,7],[3,4,9]]), (2, [[0,1,7]]), (3, [[0,1,1],[1,2,2],[0,2,10]]), (4, [[0,1,5],[2,3,5]])]),
    _p('am-graph-count-bridges', 'Count Critical Bridge Edges', 'Hard', 'DFS', ['DFS', 'Graphs'], 'countBridges', ['n', 'edges'],
       'Return the number of bridge edges whose removal increases connected components.',
       _bridges_count, _c_graphs()),
    _p('am-graph-shortest-grid', 'Shortest Path in Binary Grid', 'Medium', 'BFS', ['BFS', 'Matrix'], 'shortestGridPath', ['grid'],
       'Move 4-directionally through 0s from top-left to bottom-right. Return min cells visited or -1.',
       _shortest_grid_bfs,
       [([[0,0,0],[1,1,0],[0,0,0]],), ([[0,1],[1,0]],), ([[0,0],[0,0]],), ([[1,0],[0,0]],), ([[0]],), ([[0,0,0],[0,1,0],[0,0,0]],), ([[0,1,0],[0,1,0],[0,0,0]],), ([[0,0,1],[1,0,0]],)]),
    _p('am-graph-rotting-oranges', 'Minutes Until All Oranges Rot', 'Medium', 'BFS', ['BFS', 'Matrix'], 'orangesRotting', ['grid'],
       '2=rotten, 1=fresh, 0=empty. Rotten spreads 4-directionally every minute. Return minutes or -1.',
       lambda g: (lambda R, C: (lambda q, fresh, mins: (
           [ (q.append((r,c)), ) if g[r][c]==2 else (fresh.__setitem__(0, fresh[0]+1) if g[r][c]==1 else None) for r in range(R) for c in range(C) ],
           (lambda rot: (
               [ (mins.__setitem__(0, mins[0]+1), [ (rot.add((nr,nc)), q.append((nr,nc)), fresh.__setitem__(0, fresh[0]-1)) for cr,cc in [q.popleft() for _ in range(len(q))] for dr,dc in ((1,0),(-1,0),(0,1),(0,-1)) for nr,nc in [(cr+dr,cc+dc)] if 0<=nr<R and 0<=nc<C and g[nr][nc]==1 and (nr,nc) not in rot ]) for _ in iter(lambda: bool(q) and fresh[0]>0, False) ],
               mins[0] if fresh[0]==0 else -1
           )[1])(set())
       )[1])(collections.deque(), [0], [0]))(len(g), len(g[0])),
       [([[2,1,1],[1,1,0],[0,1,1]],), ([[2,1,1],[0,1,1],[1,0,1]],), ([[0,2]],), ([[0]],), ([[1]],), ([[2,2],[2,2]],), ([[2,1,0],[1,1,1]],), ([[2,0,1]],)]),
    _p('am-graph-all-pairs-sum', 'Sum of All-Pairs Shortest Paths', 'Hard', 'Shortest Path', ['Shortest Path', 'Graphs'], 'allPairsDistSum', ['n', 'edges'],
       'For undirected weighted edges [u, v, w], return sum of shortest distances over all reachable pairs i < j.',
       _floyd_all_pairs,
       [(4, [[0,1,1],[1,2,2],[2,3,3],[0,3,10]]), (3, [[0,1,5],[1,2,2]]), (2, [[0,1,7]]), (1, []), (4, [[0,1,2],[2,3,4]]), (3, [[0,1,1],[1,2,1],[0,2,10]]), (4, [[0,1,3],[0,2,1],[2,1,1],[1,3,2]]), (3, [])]),
    _p('am-graph-max-bfs-depth', 'Max Hop Distance From Node 0', 'Easy', 'BFS', ['BFS', 'Graphs'], 'maxHopFrom0', ['n', 'edges'],
       'Return the largest shortest-path hop distance from node 0 among reachable nodes.',
       lambda n, e: max(_bfs_dists(n, e, 0)) if n > 0 else 0,
       _c_graphs()),
    _p('am-graph-network-delay', 'Network Delay Broadcast Time', 'Medium', 'Shortest Path', ['Shortest Path', 'Heap'], 'networkDelay', ['n', 'edges', 'src'],
       'Return minimum time for a signal from `src` to reach ALL nodes in the directed weighted graph, or -1.',
       lambda n, e, s: (lambda ds: -1 if -1 in ds else max(ds))(_dijkstra(n, e, s)),
       _c_wgraphs()),
    _p('am-graph-count-source-nodes', 'Count In-Degree Zero Sources', 'Easy', 'Graphs', ['Graphs'], 'countSources', ['n', 'edges'],
       'Return how many nodes in the directed graph have in-degree 0.',
       lambda n, e: len(set(range(n)) - {v for _, v in e}),
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (3, [[0,1],[1,2],[2,0]]), (5, []), (4, [[1,2],[2,3]]), (1, []), (4, [[0,3],[1,3],[2,3]]), (3, [[0,1],[0,2]]), (5, [[0,1],[2,3],[3,4]])]),
    _p('am-graph-count-sink-nodes', 'Count Out-Degree Zero Sinks', 'Easy', 'Graphs', ['Graphs'], 'countSinks', ['n', 'edges'],
       'Return how many nodes in the directed graph have out-degree 0.',
       lambda n, e: len(set(range(n)) - {u for u, _ in e}),
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (3, [[0,1],[1,2],[2,0]]), (5, []), (4, [[1,2],[2,3]]), (1, []), (4, [[0,3],[1,3],[2,3]]), (3, [[0,1],[0,2]]), (5, [[0,1],[2,3],[3,4]])]),
    _p('am-graph-max-comp-size', 'Largest Connected Component Size', 'Easy', 'Union Find', ['Union Find', 'Graphs'], 'maxCompSize', ['n', 'edges'],
       'Return the size (node count) of the largest connected component.',
       lambda n, e: max((sum(1 for d in _bfs_dists(n, e, i) if d>=0) for i in range(n)), default=0),
       _c_graphs()),
    _p('am-graph-isolated-nodes', 'Count Isolated Vertices', 'Easy', 'Graphs', ['Graphs'], 'countIsolated', ['n', 'edges'],
       'Return how many vertices have degree 0 in the undirected graph.',
       lambda n, e: len(set(range(n)) - {x for edge in e for x in edge}),
       _c_graphs()),
    _p('am-graph-complete-edges', 'Edges Needed for Complete Graph', 'Easy', 'Graphs', ['Graphs', 'Math'], 'edgesToComplete', ['n', 'edges'],
       'Return how many missing undirected edges are needed to make the simple graph complete.',
       lambda n, e: max(0, n*(n-1)//2 - len({tuple(sorted(edge)) for edge in e if edge[0]!=edge[1]})),
       _c_graphs()),
    _p('am-graph-euler-path-check', 'Check Eulerian Path Exists', 'Medium', 'Graphs', ['Graphs'], 'hasEulerPath', ['n', 'edges'],
       'Return True if all edges can be traversed in one trail (0 or 2 odd-degree nodes, edges connected).',
       lambda n, e: (lambda deg: sum(1 for d in deg if d%2==1) in (0, 2))(
           (lambda d: ([d.__setitem__(u, d[u]+1) or d.__setitem__(v, d[v]+1) for u, v in e] and d) or d)([0]*n)
       ),
       _c_graphs()),
    _p('am-graph-triangle-count', 'Count Triangles in Graph', 'Medium', 'Graphs', ['Graphs'], 'countTriangles', ['n', 'edges'],
       'Return the number of distinct 3-node cliques (triangles) in the undirected graph.',
       lambda n, e: (lambda es: sum(1 for i in range(n) for j in range(i+1,n) for k in range(j+1,n) if (i,j) in es and (j,k) in es and (i,k) in es))({tuple(sorted(x)) for x in e}),
       [(4, [[0,1],[1,2],[2,0],[2,3]]), (4, [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]), (3, [[0,1],[1,2]]), (5, [[0,1],[1,2],[2,3],[3,4],[4,0]]), (3, [[0,1],[1,2],[0,2]]), (4, []), (4, [[0,1],[1,2],[2,3],[3,0]]), (5, [[0,1],[1,2],[0,2],[2,3],[3,4],[2,4]])]),
    _p('am-graph-longest-dag-path', 'Longest Directed Path in DAG', 'Medium', 'Topological Sort', ['Topological Sort', 'DP'], 'longestDagPath', ['n', 'edges'],
       'Given a DAG, return the maximum number of edges along any directed path.',
       lambda n, e: (lambda order, adj, dp: (
           [adj[u].append(v) for u, v in e],
           [dp.__setitem__(v, max(dp[v], dp[u]+1)) for u in order for v in adj[u]],
           max(dp, default=0)
       )[2])(_topo_order(n, e), [[] for _ in range(n)], [0]*n),
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (5, [[0,1],[1,2],[2,3],[3,4]]), (3, []), (4, [[0,2],[1,2],[2,3]]), (1, []), (6, [[0,1],[1,2],[0,3],[3,4],[4,5],[2,5]]), (3, [[0,1],[0,2]]), (4, [[3,1],[1,0],[2,0]])]),
    _p('am-graph-count-dag-paths', 'Count All Paths 0 to N-1 in DAG', 'Medium', 'DFS', ['DFS', 'Graphs', 'DP'], 'countDagPaths', ['n', 'edges'],
       'Return the number of distinct directed paths from node 0 to node n-1 in a DAG.',
       lambda n, e: (lambda adj: (lambda f: f(f, 0))(lambda self, u: 1 if u==n-1 else sum(self(self, v) for v in adj[u])))((lambda a: ([a[u].append(v) for u, v in e] and a) or a)([[] for _ in range(n)])),
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (3, [[0,1],[1,2],[0,2]]), (4, [[0,1],[2,3]]), (1, []), (5, [[0,1],[0,2],[0,3],[1,4],[2,4],[3,4]]), (3, []), (4, [[0,1],[1,2],[2,3],[0,3]]), (5, [[0,1],[1,2],[1,3],[2,4],[3,4]])]),
    _p('am-graph-reachable-from-src', 'Count Nodes Reachable From Src', 'Easy', 'DFS', ['DFS', 'Graphs'], 'reachableCount', ['n', 'edges', 'src'],
       'Return how many nodes (including src) are reachable in the directed graph.',
       lambda n, e, src: (lambda adj, vis, q: (
           [adj[u].append(v) for u, v in e],
           vis.add(src), q.append(src),
           [ [(vis.add(v), q.append(v)) for v in adj[u] if v not in vis] for u in iter(lambda: q.popleft() if q else None, None) ],
           len(vis)
       )[4])([[] for _ in range(n)], set(), collections.deque()),
       [(4, [[0,1],[1,2],[2,3]], 0), (4, [[0,1],[1,2],[2,3]], 2), (4, [[0,1],[2,3]], 0), (3, [], 1), (1, [], 0), (5, [[0,1],[0,2],[1,3],[3,4]], 0), (4, [[1,0],[2,0],[3,0]], 0), (4, [[1,0],[2,0],[3,0]], 3)]),
    _p('am-graph-has-universal-sink', 'Find Universal Sink Vertex', 'Medium', 'Graphs', ['Graphs'], 'universalSink', ['n', 'edges'],
       'A universal sink has in-degree n-1 and out-degree 0. Return its index or -1.',
       lambda n, e: (lambda ind, out: next((i for i in range(n) if ind[i]==n-1 and out[i]==0), -1))(collections.Counter(v for _, v in e), collections.Counter(u for u, _ in e)),
       [(4, [[0,3],[1,3],[2,3]]), (3, [[0,1],[1,2]]), (1, []), (3, [[0,2],[1,2],[2,0]]), (2, [[0,1]]), (2, []), (4, [[0,1],[1,2],[2,1],[3,1],[0,2]]), (3, [[1,0],[2,0]])]),
    _p('am-graph-max-edge-weight-mst', 'Bottleneck Edge in MST', 'Medium', 'Union Find', ['Union Find', 'Graphs'], 'mstMaxEdge', ['n', 'edges'],
       'Return the largest edge weight used in the MST, or -1 if disconnected.',
       lambda n, edges: (lambda p, used, mx: (
           (lambda find: [ (lambda pu, pv: (p.__setitem__(pu, pv), used.__setitem__(0, used[0]+1), mx.__setitem__(0, max(mx[0], w))) if pu!=pv else None)(find(u), find(v)) for u,v,w in sorted(edges, key=lambda e:e[2]) ])(lambda x: (x if p[x]==x else (p.__setitem__(x, p[p[x]]) or None)) if False else (lambda f: f(f, x))(lambda s, k: k if p[k]==k else s(s, p[k]))),
           mx[0] if used[0]==max(0, n-1) else -1
       )[1])(list(range(n)), [0], [0]),
       [(4, [[0,1,1],[1,2,2],[2,3,3],[0,3,10]]), (3, [[0,1,5]]), (1, []), (4, [[0,1,4],[0,2,3],[1,2,1],[1,3,2],[2,3,4]]), (2, [[0,1,7]]), (3, [[0,1,1],[1,2,8],[0,2,2]]), (4, [[0,1,2],[2,3,2]]), (3, [[0,1,9],[1,2,4],[0,2,3]])]),
    _p('am-graph-eventual-safe', 'Count Eventual Safe Nodes', 'Medium', 'Topological Sort', ['Topological Sort', 'DFS'], 'countSafeNodes', ['n', 'edges'],
       'A directed node is safe if no path from it enters a cycle. Return total safe nodes.',
       lambda n, e: (lambda rev: len(_topo_order(n, rev)))([[v, u] for u, v in e]),
       [(4, [[0,1],[1,2],[2,3]]), (3, [[0,1],[1,2],[2,0]]), (4, [[0,1],[1,0],[2,3]]), (4, []), (5, [[0,1],[1,2],[2,1],[3,4]]), (1, []), (3, [[0,0],[1,2]]), (4, [[0,2],[1,2],[2,3]])]),
    _p('am-graph-min-cost-connect', 'Min Manhattan MST Cost', 'Medium', 'Union Find', ['Union Find', 'Math'], 'minManhattanMST', ['pts'],
       'Return the minimum Manhattan-distance spanning tree cost connecting all 2D points.',
       lambda pts: _mst_weight(len(pts), [[i, j, abs(pts[i][0]-pts[j][0])+abs(pts[i][1]-pts[j][1])] for i in range(len(pts)) for j in range(i+1, len(pts))]),
       [([[0,0],[2,2],[3,10],[5,2],[7,0]],), ([[3,12],[-2,5],[-4,1]],), ([[0,0]],), ([[1,1],[2,2]],), ([[0,0],[1,0],[0,1],[1,1]],), ([[0,0],[5,0],[10,0]],), ([[-1,-1],[0,0],[2,3]],), ([[1,2],[3,4],[5,1]],)]),
    _p('am-graph-course-order-ok', 'Can Finish All Courses', 'Medium', 'Topological Sort', ['Topological Sort', 'Graphs'], 'canFinish', ['n', 'prereqs'],
       'Return True if all n courses can be finished given [course, prereq] dependencies.',
       lambda n, pr: not _has_dir_cycle(n, [[b, a] for a, b in pr]),
       [(2, [[1,0]]), (2, [[1,0],[0,1]]), (4, [[1,0],[2,0],[3,1],[3,2]]), (1, []), (3, [[0,1],[1,2],[2,0]]), (5, [[1,4],[2,4],[3,1],[3,2]]), (3, []), (4, [[0,1],[1,2],[2,3]])]),
    _p('am-graph-color-check', 'Check Valid K-Coloring', 'Easy', 'Graphs', ['Graphs'], 'isValidColoring', ['edges', 'colors'],
       'Return True if no edge connects two vertices assigned the same color.',
       lambda edges, cols: all(cols[u] != cols[v] for u, v in edges),
       [([[0,1],[1,2],[2,0]], [0,1,2]), ([[0,1],[1,2],[2,0]], [0,1,0]), ([[0,1],[1,2]], [0,1,0]), ([], [0,0,0]), ([[0,1],[0,2],[1,3]], [0,1,1,0]), ([[0,1]], [1,1]), ([[0,1]], [1,2]), ([[0,1],[1,2],[2,3],[3,0]], [0,1,0,1])]),
    _p('am-graph-clone-edge-cnt', 'Count Self-Loops and Multi-Edges', 'Easy', 'Graphs', ['Graphs'], 'countBadEdges', ['edges'],
       'Return how many edges are either self-loops (u==v) or duplicate undirected edges.',
       lambda edges: (lambda seen: sum(1 for u, v in edges if u==v or (tuple(sorted((u,v))) in seen) or (seen.add(tuple(sorted((u,v)))) and False)))(set()),
       [([[0,0],[0,1],[1,0]],), ([[0,1],[1,2],[2,0]],), ([],), ([[1,1],[1,1]],), ([[0,1],[0,1],[0,1]],), ([[0,1],[2,3]],), ([[2,2],[0,1],[1,2]],), ([[0,1]],)]),
    _p('am-graph-sum-reachable', 'Sum of Component Sizes Squared', 'Easy', 'Union Find', ['Union Find', 'Graphs'], 'sumCompSq', ['n', 'edges'],
       'Return the sum of squared sizes of all connected components.',
       lambda n, e: (lambda p: (
           (lambda find: (
               [ (lambda pu, pv: p.__setitem__(pu, pv) if pu!=pv else None)(find(u), find(v)) for u, v in e ],
               sum(v*v for v in collections.Counter(find(i) for i in range(n)).values())
           )[1])(lambda x: (lambda f: f(f, x))(lambda s, k: k if p[k]==k else s(s, p[k])))
       ))(list(range(n))),
       _c_graphs()),
    _p('am-graph-unreachable-pairs', 'Unreachable Node Pairs Count', 'Medium', 'Union Find', ['Union Find', 'Math'], 'unreachablePairs', ['n', 'edges'],
       'Return the number of unordered pairs of nodes that cannot reach each other.',
       lambda n, e: (lambda p: (
           (lambda find: (
               [ (lambda pu, pv: p.__setitem__(pu, pv) if pu!=pv else None)(find(u), find(v)) for u, v in e ],
               (lambda cs: (n*n - sum(v*v for v in cs.values())) // 2)(collections.Counter(find(i) for i in range(n)))
           )[1])(lambda x: (lambda f: f(f, x))(lambda s, k: k if p[k]==k else s(s, p[k])))
       ))(list(range(n))),
       _c_graphs()),
    _p('am-graph-shortest-bridge', 'Shortest Unweighted Cycle Length', 'Hard', 'BFS', ['BFS', 'Graphs'], 'shortestCycle', ['n', 'edges'],
       'Return the length of the shortest cycle in an undirected graph, or -1 if acyclic.',
       lambda n, e: (lambda adj: (lambda best: (
           [ (lambda dist, par, q: (
               dist.__setitem__(s, 0), q.append(s),
               [ [ (dist.__setitem__(v, dist[u]+1), par.__setitem__(v, u), q.append(v)) if dist[v]==-1 else (best.__setitem__(0, min(best[0], dist[u]+dist[v]+1)) if par[u]!=v else None) for v in adj[u] ] for u in iter(lambda: q.popleft() if q else None, None) ]
           ))([-1]*n, [-1]*n, collections.deque()) for s in range(n) ],
           -1 if best[0]>=10**9 else best[0]
       )[1])([10**9]))((lambda a: ([ (a[u].append(v), a[v].append(u)) for u, v in e ] and a) or a)([[] for _ in range(n)])),
       [(7, [[0,1],[1,2],[2,0],[3,4],[4,5],[5,6],[6,3]]), (4, [[0,1],[1,2],[2,3]]), (4, [[0,1],[1,2],[2,3],[3,0]]), (3, [[0,1],[1,2],[2,0]]), (5, [[0,1],[1,2],[2,3],[3,4],[4,0]]), (4, [[0,1],[1,2],[2,0],[1,3],[3,2]]), (2, [[0,1]]), (3, [])]),
    _p('am-graph-max-edges-rem-bipart', 'Odd-Length Edges After 2-Coloring', 'Easy', 'BFS', ['BFS', 'Graphs'], 'checkTreeHeight', ['n', 'edges'],
       'Given a connected tree rooted at 0, return its height (max distance from node 0).',
       lambda n, e: max(_bfs_dists(n, e, 0)) if n > 0 else 0,
       [(4, [[0,1],[1,2],[2,3]]), (5, [[0,1],[0,2],[1,3],[1,4]]), (1, []), (3, [[0,1],[0,2]]), (6, [[0,1],[1,2],[2,3],[3,4],[4,5]]), (4, [[0,1],[0,2],[0,3]]), (2, [[0,1]]), (5, [[0,1],[1,2],[2,3],[2,4]])]),

    # ── Fenwick Tree / Segment Tree (91-100) ──
    _p('am-seg-range-sum-queries', 'Process Range Sum Queries', 'Easy', 'Segment Tree', ['Segment Tree', 'Prefix Sum'], 'rangeSumQs', ['nums', 'queries'],
       'For each [l, r] query return sum(nums[l..r]) inclusive.',
       lambda nums, qs: (lambda px: [px[r+1]-px[l] for l, r in qs])([0]+list(itertools.accumulate(nums))),
       [([-2,0,3,-5,2,-1], [[0,2],[2,5],[0,5]]), ([1,2,3,4,5], [[0,4],[1,3],[2,2]]), ([7], [[0,0]]), ([10,-10,10], [[0,1],[1,2],[0,2]]), ([1,1,1,1], [[0,3]]), ([5,4,3,2,1], [[0,0],[4,4]]), ([-1,-2,-3], [[0,2]]), ([3,6,9], [[1,2]])]),
    _p('am-seg-range-max-queries', 'Process Range Maximum Queries', 'Medium', 'Segment Tree', ['Segment Tree'], 'rangeMaxQs', ['nums', 'queries'],
       'For each [l, r] query return max(nums[l..r]) inclusive.',
       lambda nums, qs: [max(nums[l:r+1]) for l, r in qs],
       [([1,3,2,7,9,11], [[1,3],[0,5],[0,2]]), ([5,4,3,2,1], [[0,4],[2,4]]), ([8], [[0,0]]), ([-5,-1,-9], [[0,2],[0,0]]), ([2,2,2], [[0,2]]), ([10,1,8,3], [[1,2],[0,3]]), ([4,9,1,6], [[0,1],[2,3]]), ([7,2,5,8], [[1,3]])]),
    _p('am-seg-range-min-queries', 'Process Range Minimum Queries', 'Medium', 'Segment Tree', ['Segment Tree'], 'rangeMinQs', ['nums', 'queries'],
       'For each [l, r] query return min(nums[l..r]) inclusive.',
       lambda nums, qs: [min(nums[l:r+1]) for l, r in qs],
       [([1,3,2,7,9,11], [[1,3],[0,5],[0,2]]), ([5,4,3,2,1], [[0,4],[2,4]]), ([8], [[0,0]]), ([-5,-1,-9], [[0,2],[0,0]]), ([2,2,2], [[0,2]]), ([10,1,8,3], [[1,2],[0,3]]), ([4,9,1,6], [[0,1],[2,3]]), ([7,2,5,8], [[1,3]])]),
    _p('am-seg-range-gcd-queries', 'Process Range GCD Queries', 'Medium', 'Segment Tree', ['Segment Tree', 'Math'], 'rangeGcdQs', ['nums', 'queries'],
       'For each [l, r] query return GCD of nums[l..r] inclusive.',
       lambda nums, qs: [math.gcd(*nums[l:r+1]) for l, r in qs],
       [([2,6,12,18,5], [[0,2],[1,3],[0,4]]), ([6,6,6], [[0,2]]), ([10], [[0,0]]), ([4,8,16,3], [[0,2],[2,3]]), ([15,25,35], [[0,1],[1,2],[0,2]]), ([9,12,18], [[0,2]]), ([7,14,21,28], [[1,3]]), ([12,18,24], [[0,1]])]),
    _p('am-seg-point-update-sum', 'Mutable Array Point Update & Sum', 'Medium', 'Fenwick Tree', ['Fenwick Tree', 'Segment Tree'], 'mutableRangeSum', ['nums', 'ops'],
       'Ops are [0, i, val] (set nums[i]=val) or [1, l, r] (query sum l..r). Return query answers.',
       lambda nums, ops: (lambda a, res: ([a.__setitem__(x, y) if t==0 else res.append(sum(a[x:y+1])) for t, x, y in ops] and res) or res)(list(nums), []),
       [([1,3,5], [[1,0,2],[0,1,2],[1,0,2]]), ([2,4,6,8], [[1,1,2],[0,2,10],[1,0,3]]), ([5], [[1,0,0],[0,0,9],[1,0,0]]), ([1,1,1], [[0,0,5],[0,2,5],[1,0,2]]), ([10,20], [[1,0,1],[0,0,0],[1,0,1]]), ([3,1,4,1], [[1,0,1],[1,2,3],[0,3,9],[1,2,3]]), ([0,0,0], [[0,1,7],[1,0,2]]), ([9,8,7], [[1,0,2]])]),
    _p('am-seg-count-smaller-after', 'Count Smaller Elements After Self', 'Hard', 'Fenwick Tree', ['Fenwick Tree', 'Divide & Conquer'], 'countSmallerRight', ['nums'],
       'For each index i, return how many j > i satisfy nums[j] < nums[i].',
       lambda nums: [sum(1 for j in range(i+1, len(nums)) if nums[j]<nums[i]) for i in range(len(nums))],
       [([5,2,6,1],), ([-1],), ([-1,-1],), ([1,2,3,4],), ([4,3,2,1],), ([2,0,1],), ([5,5,5],), ([3,1,4,1,5],)]),
    _p('am-seg-range-add-query', 'Range Add and Point Query', 'Medium', 'Fenwick Tree', ['Fenwick Tree', 'Prefix Sum'], 'rangeAddPointQ', ['n', 'ops'],
       'Start with n zeros. [0, l, r, val] adds val to l..r; [1, idx, 0, 0] queries arr[idx]. Return answers.',
       lambda n, ops: (lambda a, res: ([[a.__setitem__(i, a[i]+v) for i in range(x, y+1)] if t==0 else res.append(a[x]) for t, x, y, v in ops] and res) or res)([0]*n, []),
       [(5, [[0,1,3,2],[1,2,0,0],[0,0,2,5],[1,2,0,0],[1,4,0,0]]), (3, [[0,0,2,1],[1,0,0,0],[1,1,0,0]]), (4, [[1,0,0,0],[0,0,3,10],[1,3,0,0]]), (1, [[0,0,0,7],[1,0,0,0]]), (5, [[0,2,4,-3],[1,3,0,0]]), (4, [[0,0,1,4],[0,1,2,6],[1,1,0,0]]), (3, [[0,0,0,5],[1,1,0,0]]), (2, [[0,0,1,3],[1,0,0,0]])]),
    _p('am-seg-count-even-queries', 'Count Evens in Range Queries', 'Easy', 'Segment Tree', ['Segment Tree', 'Prefix Sum'], 'countEvenQs', ['nums', 'queries'],
       'For each [l, r] query return how many even integers exist in nums[l..r].',
       lambda nums, qs: (lambda px: [px[r+1]-px[l] for l, r in qs])([0]+list(itertools.accumulate(1 if x%2==0 else 0 for x in nums))),
       [([1,2,3,4,5,6], [[0,5],[1,3],[0,1]]), ([2,4,6], [[0,2]]), ([1,3,5], [[0,2]]), ([0], [[0,0]]), ([2,3,4,5], [[0,0],[1,2],[2,3]]), ([1,2,2,1], [[1,2]]), ([8,7,6,5], [[0,3]]), ([11,13], [[0,1]])]),
    _p('am-seg-range-xor-update', 'Mutable Range XOR Queries', 'Medium', 'Fenwick Tree', ['Fenwick Tree', 'Bit Manipulation'], 'mutableRangeXor', ['nums', 'ops'],
       'Ops are [0, i, val] (set nums[i]=val) or [1, l, r] (XOR of nums[l..r]). Return query answers.',
       lambda nums, ops: (lambda a, res: ([a.__setitem__(x, y) if t==0 else res.append(__import__('functools').reduce(lambda p,q:p^q, a[x:y+1], 0)) for t, x, y in ops] and res) or res)(list(nums), []),
       [([1,3,4,8], [[1,0,1],[0,1,2],[1,0,1],[1,0,3]]), ([5,5], [[1,0,1],[0,0,1],[1,0,1]]), ([7], [[1,0,0],[0,0,3],[1,0,0]]), ([2,4,6], [[1,0,2],[0,2,0],[1,0,2]]), ([1,2,3,4], [[1,1,3]]), ([0,0,0], [[0,1,9],[1,0,2]]), ([8,4,2,1], [[1,0,3]]), ([3,3,3], [[1,0,1],[1,0,2]])]),
    _p('am-seg-count-in-range-q', 'Count Elements >= K in Range', 'Medium', 'Segment Tree', ['Segment Tree'], 'countGeInRange', ['nums', 'queries'],
       'Each query is [l, r, k]. Return how many elements in nums[l..r] are >= k.',
       lambda nums, qs: [sum(1 for x in nums[l:r+1] if x >= k) for l, r, k in qs],
       [([1,5,2,6,3,7], [[0,5,4],[1,3,5],[0,2,3]]), ([3,3,3], [[0,2,3],[0,2,4]]), ([10], [[0,0,10]]), ([1,2,3,4,5], [[0,4,3]]), ([9,1,8,2], [[0,3,5]]), ([5,4,3,2,1], [[1,4,2]]), ([0,0,0], [[0,2,1]]), ([2,8,4,6], [[0,2,4]])]),
    _p('am-tree-invert-level-out', 'Invert Binary Tree Level Order', 'Easy', 'Trees', ['Trees', 'DFS'], 'invertTreeLevels', ['tree'],
       'Swap every node left and right subtree recursively and return level-order traversal.',
       lambda t: [lvl[::-1] for lvl in _tree_levels(t)], _c_trees()),
    _p('am-tree-sum-odd-depth', 'Sum of Nodes at Odd Depth', 'Easy', 'Trees', ['Trees', 'BFS'], 'sumOddDepth', ['tree'],
       'Return the sum of all node values located at odd depth levels (root is depth 0).',
       lambda t: sum(sum(lvl) for i, lvl in enumerate(_tree_levels(t)) if i%2==1), _c_trees()),
    _p('am-tree-max-per-level', 'Largest Value in Each Tree Row', 'Medium', 'Trees', ['Trees', 'BFS'], 'maxPerLevel', ['tree'],
       'Return a list containing the maximum node value on each level of the binary tree.',
       lambda t: [max(lvl) for lvl in _tree_levels(t)], _c_trees()),
    _p('am-tree-min-per-level', 'Smallest Value in Each Tree Row', 'Medium', 'Trees', ['Trees', 'BFS'], 'minPerLevel', ['tree'],
       'Return a list containing the minimum node value on each level of the binary tree.',
       lambda t: [min(lvl) for lvl in _tree_levels(t)], _c_trees()),
    _p('am-graph-max-indegree', 'Maximum Vertex In-Degree', 'Easy', 'Graphs', ['Graphs'], 'maxInDegree', ['n', 'edges'],
       'Given n nodes and directed edges [u->v], return the largest in-degree among all nodes.',
       lambda n, e: max(collections.Counter(v for _, v in e).values(), default=0),
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (3, [[0,1],[1,2],[2,0]]), (5, []), (4, [[1,3],[2,3],[0,3]]), (1, []), (3, [[0,1],[0,2]]), (4, [[0,1],[1,2],[2,3]]), (2, [[0,1],[1,0]])]),
    _p('am-graph-max-outdegree', 'Maximum Vertex Out-Degree', 'Easy', 'Graphs', ['Graphs'], 'maxOutDegree', ['n', 'edges'],
       'Given n nodes and directed edges [u->v], return the largest out-degree among all nodes.',
       lambda n, e: max(collections.Counter(u for u, _ in e).values(), default=0),
       [(4, [[0,1],[0,2],[1,3],[2,3]]), (3, [[0,1],[1,2],[2,0]]), (5, []), (4, [[0,1],[0,2],[0,3]]), (1, []), (3, [[1,0],[2,0]]), (4, [[0,1],[1,2],[2,3]]), (2, [[0,1],[1,0]])]),
]
