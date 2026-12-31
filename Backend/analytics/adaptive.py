from datetime import timedelta
from django.db import transaction
from django.utils import timezone

from .models import PlatformProfile, TopicMastery, VerifiedProblem

SPACED_INTERVALS = (1, 3, 7, 14, 30)


def compute_mastery_score(solved_count: int, failed_count: int) -> float:
    """
    Explainable rule-based mastery score in [0.0, 1.0].
    Balances volume of solved problems (up to 15 per topic) with solve accuracy.
    """
    if solved_count <= 0:
        return 0.0
    solve_factor = min(1.0, solved_count / 15.0)
    accuracy_factor = solved_count / max(1, solved_count + failed_count)
    return round(solve_factor * (0.6 + 0.4 * accuracy_factor), 3)


def recommend_difficulty(mastery_score: float, recent_fail_streak: int = 0) -> str:
    """Adjusts target difficulty based on demonstrated mastery and recent failures."""
    if recent_fail_streak >= 2 or mastery_score < 0.35:
        return 'easy'
    if mastery_score <= 0.72:
        return 'medium'
    return 'hard'


def next_interval_days(current_interval: int, passed: bool) -> int:
    """SM-2-inspired discrete spaced-repetition interval progression."""
    if not passed:
        return SPACED_INTERVALS[0]
    for step in SPACED_INTERVALS:
        if step > current_interval:
            return step
    return SPACED_INTERVALS[-1]


def update_topic_mastery_on_submission(
    user,
    topic_slug: str,
    topic_name: str,
    passed: bool,
    now=None,
) -> TopicMastery:
    """Atomically updates TopicMastery and spaced-repetition schedule for a submission."""
    now = now or timezone.now()
    slug = (topic_slug or '').strip().lower()
    name = (topic_name or slug).strip()

    with transaction.atomic():
        tm, _ = TopicMastery.objects.select_for_update().get_or_create(
            user=user,
            topic_slug=slug,
            defaults={'topic_name': name},
        )
        tm.topic_name = name
        tm.attempt_count += 1
        if passed:
            tm.solved_count += 1
            tm.recent_fail_streak = 0
        else:
            tm.failed_count += 1
            tm.recent_fail_streak += 1

        tm.mastery_score = compute_mastery_score(tm.solved_count, tm.failed_count)
        tm.recommended_difficulty = recommend_difficulty(tm.mastery_score, tm.recent_fail_streak)
        tm.interval_days = next_interval_days(tm.interval_days, passed)
        tm.last_practiced_at = now
        tm.next_review_at = now + timedelta(days=tm.interval_days)
        tm.save()
        return tm


def sync_topic_mastery_from_platforms(user) -> list[TopicMastery]:
    """
    Reconciles connected platform TopicStats into TopicMastery without duplicating
    or overwriting in-app attempt/failure history.
    """
    profiles = (
        PlatformProfile.objects
        .filter(user=user)
        .prefetch_related('topic_stats')
    )
    aggregated: dict[str, tuple[str, int]] = {}
    for prof in profiles:
        for ts in prof.topic_stats.all():
            slug = (ts.topic_slug or '').strip().lower()
            if not slug or slug.startswith('*') or (ts.topic_name or '').startswith('*'):
                continue
            prev_name, prev_solved = aggregated.get(slug, (ts.topic_name, 0))
            aggregated[slug] = (prev_name or ts.topic_name, prev_solved + int(ts.problems_solved or 0))

    updated = []
    with transaction.atomic():
        for slug, (name, platform_solved) in aggregated.items():
            tm, _ = TopicMastery.objects.select_for_update().get_or_create(
                user=user,
                topic_slug=slug,
                defaults={'topic_name': name},
            )
            if platform_solved > tm.solved_count:
                tm.solved_count = platform_solved
            tm.mastery_score = compute_mastery_score(tm.solved_count, tm.failed_count)
            tm.recommended_difficulty = recommend_difficulty(tm.mastery_score, tm.recent_fail_streak)
            tm.save()
            updated.append(tm)
    return updated


def build_adaptive_recommendations(user, limit: int = 6, now=None) -> dict:
    """
    Generates explainable, prioritized topic & problem recommendations:
    1. Spaced-repetition revisions due (next_review_at <= now)
    2. Persistent knowledge gaps (failed_count >= 2 and mastery_score < 0.5)
    3. Progressive weak/developing topics (lowest mastery_score)
    Excludes already-solved problems for the user.
    """
    now = now or timezone.now()
    masteries = list(TopicMastery.objects.filter(user=user))

    if not masteries:
        sync_topic_mastery_from_platforms(user)
        masteries = list(TopicMastery.objects.filter(user=user))

    from dsa.models import Problem, Submission
    solved_problem_ids = set(
        Submission.objects.filter(user=user, status='accepted').values_list('problem_id', flat=True)
    )
    solved_slugs = set(
        VerifiedProblem.objects.filter(user=user).values_list('slug', flat=True)
    )

    due_revisions = []
    persistent_gaps = []
    developing = []

    for tm in masteries:
        if tm.next_review_at and tm.next_review_at <= now:
            due_revisions.append((tm, 'revision_due', f'Spaced-repetition review due ({tm.interval_days}d interval).'))
        elif tm.failed_count >= 2 and tm.mastery_score < 0.5:
            persistent_gaps.append((tm, 'persistent_gap', f'Recurring mistakes detected ({tm.failed_count} failed attempts).'))
        else:
            developing.append((tm, 'weak_topic', f'Mastery {int(tm.mastery_score * 100)}% — build consistency.'))

    developing.sort(key=lambda item: item[0].mastery_score)
    prioritized = (due_revisions + persistent_gaps + developing)[:limit]

    recommendations = []
    for tm, category, reason in prioritized:
        candidate = (
            Problem.objects
            .filter(is_active=True, tags__name__iexact=tm.topic_name, difficulty=tm.recommended_difficulty)
            .exclude(id__in=solved_problem_ids)
            .exclude(slug__in=solved_slugs)
            .order_by('id')
            .first()
        )
        if candidate is None:
            candidate = (
                Problem.objects
                .filter(is_active=True, tags__name__iexact=tm.topic_name)
                .exclude(id__in=solved_problem_ids)
                .exclude(slug__in=solved_slugs)
                .order_by('id')
                .first()
            )

        suggested = None
        if candidate is not None:
            from ai_engine.patterns import identify_problem_patterns
            pat = identify_problem_patterns(candidate)
            suggested = {
                'id': candidate.id,
                'title': candidate.title,
                'slug': candidate.slug,
                'difficulty': candidate.difficulty,
                'patterns': [p['slug'] for p in pat['patterns']],
                'prerequisites': pat['prerequisites'],
            }

        recommendations.append({
            'topic_slug': tm.topic_slug,
            'topic_name': tm.topic_name,
            'category': category,
            'reason': reason,
            'mastery_score': tm.mastery_score,
            'recommended_difficulty': tm.recommended_difficulty,
            'interval_days': tm.interval_days,
            'suggested_problem': suggested,
        })

    return {
        'recommendations': recommendations,
        'due_revisions_count': len(due_revisions),
        'persistent_gaps_count': len(persistent_gaps),
        'total_tracked_topics': len(masteries),
    }
