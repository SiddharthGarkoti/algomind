"""
Structured Misconception Knowledge Base for MILO.
Provides curated DSA misconceptions, evidence-gated matching,
mode-isolated learner tracking, and follow-up remediation verification.
"""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .learner import resolve_mode
from .models import LearnerMisconception, MisconceptionEntry

SEED_MISCONCEPTIONS = [
    {
        'slug': 'off-by-one-array-bounds',
        'title': 'Off-by-one loop boundary or array indexing',
        'topic': 'arrays',
        'concept': 'Loop bounds and 0-based indexing',
        'pattern': 'two_pointers',
        'difficulty': 'easy',
        'keywords': ['indexerror', 'out of bounds', 'out of range', 'len(', 'off-by-one'],
        'explanation': 'Accessing index `len(arr)` or `i + 1` at the last iteration exceeds valid `0..len-1` bounds.',
        'underlying_cause': 'Conflating 1-based length with 0-based maximum index.',
        'corrective_approach': 'Verify loop termination (`i < len(arr) - 1` when accessing `arr[i + 1]`) on a 2-element trace.',
    },
    {
        'slug': 'list-membership-in-loop-tle',
        'title': 'Linear O(n) lookup inside loop causing O(n^2) TLE',
        'topic': 'hashing',
        'concept': 'Amortized O(1) hash lookup vs O(n) list scan',
        'pattern': 'hashing',
        'difficulty': 'easy',
        'keywords': ['time limit', 'tle', 'nested loop', '10^5', 'o(n^2)', 'too slow'],
        'explanation': 'Using `in list` or a nested scan inside a loop multiplies work to O(n^2), exceeding 10^5 limits.',
        'underlying_cause': 'Treating sequence membership or inner scans as constant-time operations.',
        'corrective_approach': 'Replace inner linear scans with a hash set/map for O(1) average lookup.',
    },
    {
        'slug': 'binary-search-infinite-mid-loop',
        'title': 'Binary search non-shrinking interval (infinite loop)',
        'topic': 'binary-search',
        'concept': 'Monotonic search space contraction',
        'pattern': 'binary_search',
        'difficulty': 'medium',
        'keywords': ['binary search', 'hangs', 'infinite loop', 'left = mid', 'target'],
        'explanation': 'Setting `left = mid` with floor `mid = (left + right) // 2` stalls when `right == left + 1`.',
        'underlying_cause': 'Search interval fails to strictly shrink on every iteration.',
        'corrective_approach': 'Ensure `left = mid + 1` or `right = mid - 1` (or ceil mid) and test on a 2-element array.',
    },
    {
        'slug': 'sliding-window-missing-shrink',
        'title': 'Sliding window fails to shrink invalid left boundary',
        'topic': 'sliding-window',
        'concept': 'Two-pointer window invariant',
        'pattern': 'sliding_window',
        'difficulty': 'medium',
        'keywords': ['sliding window', 'subarray', 'substring', 'while', 'shrink', 'window'],
        'explanation': 'Using `if` instead of `while` to advance `left` leaves the window violating the constraint.',
        'underlying_cause': 'Assuming removing one element restores validity.',
        'corrective_approach': 'Use a `while` loop to restore the window invariant before updating the answer.',
    },
    {
        'slug': 'missing-empty-boundary-guard',
        'title': 'Missing empty or single-element boundary guard',
        'topic': 'arrays',
        'concept': 'Degenerate base-case handling',
        'pattern': 'two_pointers',
        'difficulty': 'easy',
        'keywords': ['empty', 'single element', 'null', 'none', 'boundary', 'edge case'],
        'explanation': 'Assuming `arr[0]` exists or `n >= 2` crashes or returns wrong defaults on empty/1-item inputs.',
        'underlying_cause': 'Designing only for typical multi-element examples.',
        'corrective_approach': 'Add explicit early returns for `len == 0` and `len == 1` before main logic.',
    },
    {
        'slug': 'graph-missing-visited-set',
        'title': 'Graph traversal revisiting nodes without visited tracking',
        'topic': 'graphs',
        'concept': 'Cycle avoidance in BFS/DFS',
        'pattern': 'graphs_bfs_dfs',
        'difficulty': 'medium',
        'keywords': ['graph', 'bfs', 'dfs', 'cycle', 'recursionerror', 'visited'],
        'explanation': 'Traversing cyclic graphs without marking nodes visited on enqueue/entry causes infinite recursion or TLE.',
        'underlying_cause': 'Assuming graphs are acyclic like trees.',
        'corrective_approach': 'Mark nodes in a `visited` set immediately when discovered/enqueued.',
    },
    {
        'slug': 'dp-missing-base-case',
        'title': 'Dynamic programming missing or misindexed base case',
        'topic': 'dynamic-programming',
        'concept': 'DP base-case initialization',
        'pattern': 'dynamic_programming',
        'difficulty': 'medium',
        'keywords': ['dp', 'base case', 'dp[0]', 'memoization', 'wrong answer'],
        'explanation': 'Leaving `dp[0]` uninitialized or sized `n` instead of `n + 1` propagates incorrect values through transitions.',
        'underlying_cause': 'Skipping base-state verification before writing the recurrence loop.',
        'corrective_approach': 'Explicitly verify `dp[0]` and `dp[1]` for `n = 0` and `n = 1` before coding transitions.',
    },
    {
        'slug': 'two-pointers-unsorted-assumption',
        'title': 'Applying converging two pointers on an unsorted array',
        'topic': 'two-pointers',
        'concept': 'Monotonicity precondition for two pointers',
        'pattern': 'two_pointers',
        'difficulty': 'easy',
        'keywords': ['two pointer', 'unsorted', 'sort', 'pair', 'wrong answer'],
        'explanation': 'Advancing `left` or `right` based on sum comparison assumes sorted order; on unsorted input, valid pairs are skipped.',
        'underlying_cause': 'Omitting the sorting precondition or index-preservation requirement.',
        'corrective_approach': 'Sort the array first (if indices are not required) or use a hash map for O(n) unsorted lookup.',
    },
    {
        'slug': 'heap-wrong-comparator-polarity',
        'title': 'Using max-heap instead of min-heap for Top-K largest',
        'topic': 'heap',
        'concept': 'Bounded min-heap of size K',
        'pattern': 'heap',
        'difficulty': 'medium',
        'keywords': ['heap', 'priority queue', 'kth largest', 'top k', 'min-heap'],
        'explanation': 'Python `heapq` is a min-heap by default; keeping a size-K min-heap yields O(n log k) for Kth largest.',
        'underlying_cause': 'Confusing Kth-largest retention (evict smallest -> min-heap) with sorting.',
        'corrective_approach': 'Maintain a min-heap of size K and pop whenever `len(heap) > k`.',
    },
    {
        'slug': 'recursion-missing-null-guard',
        'title': 'Tree recursion missing None/null base guard',
        'topic': 'trees',
        'concept': 'Null-node base case in tree DFS',
        'pattern': 'trees_dfs',
        'difficulty': 'easy',
        'keywords': ['tree', 'node', 'none', 'nullpointer', 'attributeerror', 'recursion'],
        'explanation': 'Accessing `node.left` or `node.val` before checking `if not node: return` crashes at leaf children.',
        'underlying_cause': 'Checking child existence inconsistently instead of handling `None` at function entry.',
        'corrective_approach': 'Place `if node is None: return ...` as the first line of the recursive helper.',
    },
]


def ensure_default_misconceptions() -> None:
    for item in SEED_MISCONCEPTIONS:
        MisconceptionEntry.objects.get_or_create(
            slug=item['slug'],
            defaults=item,
        )


def search_misconceptions(
    *,
    topic: str = '',
    pattern: str = '',
    difficulty: str = '',
    query: str = '',
):
    ensure_default_misconceptions()
    qs = MisconceptionEntry.objects.filter(is_active=True)
    if topic:
        qs = qs.filter(topic__icontains=topic.strip())
    if pattern:
        qs = qs.filter(pattern__icontains=pattern.strip())
    if difficulty:
        qs = qs.filter(difficulty=difficulty.strip().lower())
    if query:
        q = query.strip()
        qs = qs.filter(
            Q(title__icontains=q) | Q(concept__icontains=q) | Q(explanation__icontains=q)
        )
    return qs


def match_misconception(
    *,
    category: str = '',
    message: str = '',
    code: str = '',
    error_output: str = '',
    topic: str = '',
) -> MisconceptionEntry | None:
    """
    Matches diagnostic evidence against curated MisconceptionEntry records.
    Requires >= 2 supporting signals (or explicit error cue + keyword) so a single
    incorrect answer never triggers a false misconception assignment.
    """
    ensure_default_misconceptions()
    combined = f"{message}\n{error_output}\n{code}\n{topic}".lower().strip()
    if len(combined) < 10:
        return None

    best_entry = None
    best_score = 0
    for entry in MisconceptionEntry.objects.filter(is_active=True):
        hits = sum(1 for kw in (entry.keywords or []) if str(kw).lower() in combined)
        if topic and entry.topic.lower() in topic.lower():
            hits += 1
        if hits >= 2 and hits > best_score:
            best_score = hits
            best_entry = entry
    return best_entry


def record_learner_misconception(
    user,
    mode: str,
    misconception: MisconceptionEntry,
    *,
    confidence: float = 0.75,
) -> LearnerMisconception:
    resolved_mode = resolve_mode(mode)
    with transaction.atomic():
        lm, created = LearnerMisconception.objects.select_for_update().get_or_create(
            user=user,
            mode=resolved_mode,
            misconception=misconception,
            defaults={'confidence': confidence, 'status': 'active'},
        )
        if not created:
            lm.evidence_count += 1
            lm.confidence = round(max(lm.confidence, confidence), 3)
            if lm.status == 'resolved':
                lm.status = 'active'
                lm.resolved_at = None
            lm.save(update_fields=['evidence_count', 'confidence', 'status', 'resolved_at', 'last_seen_at'])
        return lm


def verify_misconception_remediation(
    user,
    mode: str,
    *,
    topic_slug: str = '',
    passed_independently: bool = False,
) -> int:
    """
    Updates active LearnerMisconception entries after a follow-up assessment.
    Marks as 'resolved' once 2 independent follow-up passes are verified.
    """
    resolved_mode = resolve_mode(mode)
    updated_count = 0
    with transaction.atomic():
        qs = LearnerMisconception.objects.select_for_update().filter(
            user=user, mode=resolved_mode, status__in=('active', 'remediated')
        ).select_related('misconception')
        if topic_slug:
            qs = qs.filter(
                Q(misconception__topic__icontains=topic_slug)
                | Q(misconception__pattern__icontains=topic_slug)
            )
        for lm in qs:
            lm.remediation_attempts += 1
            if passed_independently:
                lm.follow_up_passes += 1
                if lm.follow_up_passes >= 2:
                    lm.status = 'resolved'
                    lm.resolved_at = timezone.now()
                else:
                    lm.status = 'remediated'
            lm.save(update_fields=['remediation_attempts', 'follow_up_passes', 'status', 'resolved_at', 'last_seen_at'])
            updated_count += 1
    return updated_count
