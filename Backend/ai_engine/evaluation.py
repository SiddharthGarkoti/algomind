"""
Learning Evaluation Engine for MILO.
Computes reproducible, evidence-based evaluations per MILO mode using
verified assessments, active-learning attempts, hint dependency,
difficulty weighting, unseen-problem performance, and historical trends.
"""
from django.utils import timezone

from analytics.models import TopicMastery
from .learner import resolve_mode
from .models import ActiveExerciseAttempt, LEARNER_MODES, LearnerModeProfile, LearnerObservation

DIFFICULTY_WEIGHTS = {'easy': 1.0, 'medium': 1.5, 'hard': 2.0}


def _compute_historical_trend(attempts: list[ActiveExerciseAttempt]) -> str:
    """Compares recent half vs earlier half of chronological attempts."""
    evaluated = [a for a in attempts if a.is_correct is not None]
    if len(evaluated) < 4:
        return 'insufficient_data'

    mid = len(evaluated) // 2
    earlier = evaluated[:mid]
    recent = evaluated[mid:]

    def _avg_quality(items):
        total = 0.0
        for a in items:
            if a.is_independent:
                total += 1.0
            elif a.is_correct:
                total += 0.5
        return total / len(items)

    delta = _avg_quality(recent) - _avg_quality(earlier)
    if delta >= 0.15:
        return 'improving'
    if delta <= -0.15:
        return 'regressing'
    return 'stable'


def evaluate_mode_learning(user, mode: str, *, now=None) -> dict:
    """
    Produces a structured, explainable evaluation for a single MILO mode.
    Strictly isolated to (user, mode).
    """
    now = now or timezone.now()
    resolved_mode = resolve_mode(mode)
    profile = LearnerModeProfile.objects.filter(user=user, mode=resolved_mode).first()

    attempts = list(
        ActiveExerciseAttempt.objects
        .filter(user=user, session__mode=resolved_mode)
        .order_by('created_at')
    )
    evaluated = [a for a in attempts if a.is_correct is not None]
    total_eval = len(evaluated)

    independent_count = sum(1 for a in evaluated if a.is_independent)
    assisted_count = sum(1 for a in evaluated if a.is_correct and not a.is_independent)
    hinted_count = sum(1 for a in evaluated if a.hints_used > 0)

    independent_rate = round(independent_count / total_eval, 3) if total_eval else 0.0
    assisted_rate = round(assisted_count / total_eval, 3) if total_eval else 0.0
    hint_dep_rate = round(hinted_count / total_eval, 3) if total_eval else 0.0

    # Difficulty-weighted score (independent=1.0, assisted=0.5, failed=0.0)
    weighted_num = 0.0
    weighted_den = 0.0
    for a in evaluated:
        w = DIFFICULTY_WEIGHTS.get(a.difficulty, 1.0)
        weighted_den += w
        if a.is_independent:
            weighted_num += w * 1.0
        elif a.is_correct:
            weighted_num += w * 0.5
    diff_weighted_score = round(weighted_num / weighted_den, 3) if weighted_den > 0 else 0.0

    # Unseen problem performance (attempts with a linked Problem solved on first try)
    unseen_attempts = [a for a in evaluated if a.problem_id is not None]
    unseen_first_pass = sum(1 for a in unseen_attempts if a.is_correct and a.attempts_count == 1)
    unseen_pass_rate = round(unseen_first_pass / len(unseen_attempts), 3) if unseen_attempts else None

    # Verified vs inferred evidence ratio (prevents activity volume from inflating progress)
    obs_total = (
        (profile.verified_obs_count + profile.interaction_count + profile.inferred_obs_count)
        if profile else 0
    )
    verified_ratio = round((profile.verified_obs_count / obs_total), 3) if (profile and obs_total) else 0.0

    # Persistent weaknesses & topics needing revision from TopicMastery
    revisions_due = list(
        TopicMastery.objects
        .filter(user=user, next_review_at__lte=now)
        .values_list('topic_name', flat=True)[:5]
    )
    persistent_gaps = [g['name'] for g in (profile.knowledge_gaps if profile else [])[:5] if g.get('name')]
    recurring_mistakes = [m['name'] for m in (profile.recurring_mistakes if profile else [])[:5] if m.get('name')]

    # Explainable composite score: 0.0 when no verified assessment attempts exist
    evaluation_score = (
        round(0.45 * diff_weighted_score + 0.35 * independent_rate + 0.20 * (1.0 - hint_dep_rate), 3)
        if total_eval > 0 else 0.0
    )
    trend = _compute_historical_trend(evaluated)

    return {
        'mode': resolved_mode,
        'evaluation_score': evaluation_score,
        'difficulty_weighted_score': diff_weighted_score,
        'independent_pass_rate': independent_rate,
        'assisted_pass_rate': assisted_rate,
        'hint_dependency_rate': hint_dep_rate,
        'unseen_problem_pass_rate': unseen_pass_rate,
        'verified_evidence_ratio': verified_ratio,
        'total_evaluated_attempts': total_eval,
        'trend': trend,
        'persistent_weaknesses': persistent_gaps,
        'recurring_mistakes': recurring_mistakes,
        'topics_needing_revision': revisions_due,
        'profile_confidence': profile.confidence if profile else 0.0,
    }


def evaluate_all_modes(user, *, now=None) -> dict:
    """Evaluates all 5 MILO modes independently and returns an aggregate summary."""
    now = now or timezone.now()
    modes = [evaluate_mode_learning(user, m, now=now) for m, _ in LEARNER_MODES]
    active_modes = [m for m in modes if m['total_evaluated_attempts'] > 0]
    avg_indep = (
        round(sum(m['independent_pass_rate'] for m in active_modes) / len(active_modes), 3)
        if active_modes else 0.0
    )
    return {
        'modes': modes,
        'summary': {
            'evaluated_modes_count': len(active_modes),
            'overall_independent_rate': avg_indep,
            'modes_needing_attention': [
                m['mode'] for m in active_modes if m['evaluation_score'] < 0.5 or m['trend'] == 'regressing'
            ],
        },
    }
