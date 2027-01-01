"""
Problem-Solving Pattern Intelligence for MILO.
Maps problems, statements, constraints, and examples to a canonical
algorithmic pattern taxonomy, identifies prerequisites, finds related
problems in increasing difficulty, and computes evidence-based proficiency.
"""
from django.db.models import Q

from dsa.models import Problem, Submission

DIFFICULTY_ORDER = {'easy': 0, 'medium': 1, 'hard': 2}

PATTERN_TAXONOMY: dict[str, dict] = {
    'hashing': {
        'name': 'Hashing / Hash Table',
        'prerequisites': ['arrays'],
        'keywords': ('hash', 'map', 'set', 'frequency', 'anagram', 'two sum', 'o(1) lookup', 'duplicate'),
        'constraint_cues': ('10^5', '10^6'),
        'techniques': ['Frequency counting', 'Complement lookup'],
    },
    'two_pointers': {
        'name': 'Two Pointers',
        'prerequisites': ['arrays', 'sorting'],
        'keywords': ('two pointer', 'sorted', 'triplet', '3sum', 'palindrome', 'pair', 'in-place'),
        'constraint_cues': ('10^4', '10^5'),
        'techniques': ['Converging left/right pointers', 'Fast/slow pointers'],
    },
    'sliding_window': {
        'name': 'Sliding Window',
        'prerequisites': ['arrays', 'hashing'],
        'keywords': ('subarray', 'substring', 'window', 'contiguous', 'longest', 'at most k'),
        'constraint_cues': ('10^5',),
        'techniques': ['Variable-size window', 'Fixed-size window'],
    },
    'prefix_sum': {
        'name': 'Prefix Sum',
        'prerequisites': ['arrays'],
        'keywords': ('prefix', 'range sum', 'subarray sum', 'cumulative'),
        'constraint_cues': ('10^5',),
        'techniques': ['Prefix sum + hash map'],
    },
    'binary_search': {
        'name': 'Binary Search',
        'prerequisites': ['arrays', 'sorting'],
        'keywords': ('binary search', 'sorted', 'monotonic', 'rotated', 'o(log n)', 'minimum capacity'),
        'constraint_cues': ('10^9', '10^5', 'log n'),
        'techniques': ['Search on index', 'Binary search on answer'],
    },
    'stack': {
        'name': 'Stack / Monotonic Stack',
        'prerequisites': ['arrays'],
        'keywords': ('stack', 'parentheses', 'bracket', 'next greater', 'monotonic', 'histogram'),
        'constraint_cues': ('10^5',),
        'techniques': ['Bracket matching', 'Monotonic decreasing/increasing stack'],
    },
    'linked_list': {
        'name': 'Linked List',
        'prerequisites': [],
        'keywords': ('linked list', 'node', 'cycle', 'reverse list', 'merge list'),
        'constraint_cues': (),
        'techniques': ['Dummy head', 'Slow/fast cycle detection'],
    },
    'trees_dfs': {
        'name': 'Trees & DFS',
        'prerequisites': ['recursion'],
        'keywords': ('tree', 'binary tree', 'bst', 'root', 'leaf', 'depth', 'lca'),
        'constraint_cues': ('10^4',),
        'techniques': ['Pre/In/Post-order DFS', 'Level-order BFS'],
    },
    'graphs_bfs_dfs': {
        'name': 'Graphs (BFS / DFS)',
        'prerequisites': ['trees_dfs', 'hashing'],
        'keywords': ('graph', 'edge', 'vertex', 'island', 'grid', 'shortest path', 'connected'),
        'constraint_cues': ('10^4', '10^5'),
        'techniques': ['BFS shortest unweighted path', 'Visited-set DFS'],
    },
    'topological_sort': {
        'name': 'Topological Sort',
        'prerequisites': ['graphs_bfs_dfs'],
        'keywords': ('course schedule', 'prerequisite', 'dag', 'directed acyclic', 'indegree', 'topological'),
        'constraint_cues': (),
        'techniques': ["Kahn's BFS indegree", 'DFS cycle detection'],
    },
    'dynamic_programming': {
        'name': 'Dynamic Programming',
        'prerequisites': ['recursion', 'arrays'],
        'keywords': ('dp', 'dynamic programming', 'knapsack', 'subsequence', 'ways', 'minimum cost', 'memoization'),
        'constraint_cues': ('10^3', '10^4'),
        'techniques': ['1D/2D tabulation', 'Memoized recursion'],
    },
    'backtracking': {
        'name': 'Backtracking',
        'prerequisites': ['recursion'],
        'keywords': ('backtrack', 'permutation', 'combination', 'subset', 'n-queens', 'generate all'),
        'constraint_cues': ('<= 20', '<= 15', '<= 12'),
        'techniques': ['Choose / explore / unchoose', 'Pruning'],
    },
    'bit_manipulation': {
        'name': 'Bit Manipulation',
        'prerequisites': [],
        'keywords': ('bit', 'xor', 'bitmask', 'power of two', 'single number'),
        'constraint_cues': ('<= 20',),
        'techniques': ['XOR cancellation', 'Subset bitmasking'],
    },
    'heap': {
        'name': 'Heap / Priority Queue',
        'prerequisites': ['arrays'],
        'keywords': ('heap', 'priority queue', 'kth largest', 'top k', 'median', 'merge k'),
        'constraint_cues': ('10^5',),
        'techniques': ['Min-heap of size K', 'Two-heap median'],
    },
    'greedy': {
        'name': 'Greedy',
        'prerequisites': ['sorting'],
        'keywords': ('greedy', 'interval', 'merge intervals', 'activity', 'jump game'),
        'constraint_cues': ('10^5',),
        'techniques': ['Sort by end/start time', 'Local optimal choice'],
    },
}

CONCEPT_ALIASES = {
    'arrays': 'Arrays',
    'sorting': 'Sorting',
    'recursion': 'Recursion',
}


def identify_problem_patterns(
    problem=None,
    *,
    statement: str = '',
    constraints: str = '',
    examples: str = '',
) -> dict:
    """
    Identifies valid algorithmic patterns from Problem metadata + statement/constraints/examples.
    Returns multiple valid patterns ordered by confidence score.
    """
    tag_names = []
    title = ''
    desc = statement or ''
    cons = constraints or ''
    ex = examples or ''

    if problem is not None:
        title = problem.title or ''
        desc = f"{problem.description or ''}\n{desc}".strip()
        cons = f"{problem.constraints or ''}\n{cons}".strip()
        ex = f"{problem.examples or ''}\n{ex}".strip()
        try:
            tag_names = [t.name.lower() for t in problem.tags.all()]
        except Exception:
            tag_names = []

    text_blob = f"{title}\n{desc}\n{ex}\n{' '.join(tag_names)}".lower()
    cons_blob = cons.lower()

    scored: list[tuple[str, float]] = []
    for slug, meta in PATTERN_TAXONOMY.items():
        score = 0.0
        for kw in meta['keywords']:
            if kw in text_blob:
                score += 0.35
        if slug.replace('_', ' ') in tag_names or meta['name'].lower() in tag_names:
            score += 0.5
        for cue in meta['constraint_cues']:
            if cue in cons_blob:
                score += 0.15
        if score >= 0.30:
            scored.append((slug, round(min(1.0, score), 3)))

    scored.sort(key=lambda x: x[1], reverse=True)
    if not scored:
        scored = [('hashing', 0.3)]

    patterns = []
    prereqs: list[str] = []
    techniques: list[str] = []
    seen_prereq = set()

    for slug, conf in scored[:3]:
        meta = PATTERN_TAXONOMY[slug]
        patterns.append({'slug': slug, 'name': meta['name'], 'confidence': conf})
        for p in meta['prerequisites']:
            if p not in seen_prereq:
                seen_prereq.add(p)
                prereqs.append(p)
        techniques.extend(meta['techniques'][:2])

    return {
        'primary_pattern': patterns[0]['slug'],
        'patterns': patterns,
        'prerequisites': prereqs,
        'techniques': list(dict.fromkeys(techniques))[:4],
    }


def get_learner_pattern_proficiency(user, pattern_slug: str) -> float:
    """Computes evidence-based proficiency [0.0..1.0] from verified accepted submissions."""
    if user is None or not getattr(user, 'pk', None) or pattern_slug not in PATTERN_TAXONOMY:
        return 0.0
    meta = PATTERN_TAXONOMY[pattern_slug]
    kw_filter = Q()
    for kw in meta['keywords'][:4]:
        kw_filter |= Q(problem__title__icontains=kw) | Q(problem__tags__name__icontains=kw)
    solved = (
        Submission.objects
        .filter(user=user, status='accepted')
        .filter(kw_filter)
        .values('problem_id')
        .distinct()
        .count()
    )
    return round(min(1.0, solved / 5.0), 3)


def check_pattern_prerequisites(user, prerequisites: list[str]) -> list[str]:
    """Returns prerequisite slugs where the learner lacks verified proficiency (< 0.3)."""
    missing = []
    for p in prerequisites:
        if p in PATTERN_TAXONOMY:
            if get_learner_pattern_proficiency(user, p) < 0.3:
                missing.append(p)
        elif p in CONCEPT_ALIASES and user is not None and getattr(user, 'pk', None):
            has_solved = Submission.objects.filter(
                user=user, status='accepted', problem__tags__name__icontains=p
            ).exists()
            if not has_solved:
                missing.append(p)
    return missing


def find_related_problems(
    user,
    *,
    problem=None,
    pattern_slugs: list[str] | None = None,
    limit: int = 5,
) -> list[dict]:
    """Finds unseen related problems matching the pattern(s), ordered easy -> medium -> hard."""
    slugs = [s for s in (pattern_slugs or []) if s in PATTERN_TAXONOMY]
    if not slugs and problem is not None:
        slugs = [p['slug'] for p in identify_problem_patterns(problem)['patterns']]

    solved_ids = set()
    if user is not None and getattr(user, 'pk', None):
        solved_ids = set(
            Submission.objects.filter(user=user, status='accepted').values_list('problem_id', flat=True)
        )

    qs = Problem.objects.filter(is_active=True).exclude(id__in=solved_ids)
    if problem is not None:
        qs = qs.exclude(id=problem.id)

    kw_filter = Q()
    for s in slugs:
        for kw in PATTERN_TAXONOMY[s]['keywords'][:4]:
            kw_filter |= Q(title__icontains=kw) | Q(description__icontains=kw) | Q(tags__name__icontains=kw)
    if kw_filter:
        qs = qs.filter(kw_filter).distinct()

    candidates = list(qs[:30])
    candidates.sort(key=lambda p: (DIFFICULTY_ORDER.get((p.difficulty or 'easy').lower(), 0), p.id))
    return [
        {
            'id': p.id,
            'title': p.title,
            'slug': p.slug,
            'difficulty': p.difficulty,
        }
        for p in candidates[:limit]
    ]
