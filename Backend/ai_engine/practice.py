"""
Deliberate Practice Engine for MILO.
Combines mode-isolated LearnerModeProfile, LearnerMisconception, TopicMastery
spaced repetition, Pattern Intelligence, and ActiveLearningSession to generate
targeted practice without duplicating scheduling or problem databases.
"""
from django.utils import timezone

from analytics.adaptive import update_topic_mastery_on_submission
from analytics.models import TopicMastery
from .active_learning import start_or_continue_session, submit_exercise_answer
from .learner import get_or_create_mode_profile, resolve_mode
from .models import ActiveExerciseAttempt, ActiveLearningSession, LearnerMisconception
from .patterns import find_related_problems


def generate_deliberate_practice_session(
    user,
    *,
    mode: str = 'tutor',
    limit: int = 3,
    now=None,
) -> dict:
    """
    Selects the highest-priority learning target for (user, mode):
      1. Active/remediated LearnerMisconception in this mode
      2. Due spaced-repetition TopicMastery (next_review_at <= now)
      3. Mode-specific knowledge gap or lowest TopicMastery
    Never recommends random problems when verified gaps or due revisions exist.
    """
    now = now or timezone.now()
    resolved_mode = resolve_mode(mode)
    profile = get_or_create_mode_profile(user, resolved_mode)

    target_topic = ''
    diagnosis_category = ''
    difficulty = None
    focus_reason = 'progressive_practice'
    misconception_slug = None

    # 1. Reassess active/remediated misconceptions in this mode
    active_misc = (
        LearnerMisconception.objects
        .filter(user=user, mode=resolved_mode, status__in=('active', 'remediated'))
        .select_related('misconception')
        .order_by('-last_seen_at')
        .first()
    )
    if active_misc is not None:
        m = active_misc.misconception
        target_topic = m.topic
        diagnosis_category = m.pattern or 'algorithmic'
        difficulty = m.difficulty
        focus_reason = f'misconception_reassessment:{m.slug}'
        misconception_slug = m.slug
    else:
        # 2. Spaced-repetition due topic
        due_tm = (
            TopicMastery.objects
            .filter(user=user, next_review_at__lte=now)
            .order_by('next_review_at', 'mastery_score')
            .first()
        )
        if due_tm is not None:
            target_topic = due_tm.topic_slug
            difficulty = due_tm.recommended_difficulty
            focus_reason = f'spaced_repetition_due:{due_tm.topic_slug}'
        elif profile.knowledge_gaps:
            # 3. Mode-specific gap
            gap_name = profile.knowledge_gaps[0].get('name', '')
            target_topic = gap_name.lower().replace(' ', '-')
            focus_reason = f'mode_knowledge_gap:{gap_name}'
        else:
            weak_tm = TopicMastery.objects.filter(user=user).order_by('mastery_score').first()
            if weak_tm is not None:
                target_topic = weak_tm.topic_slug
                difficulty = weak_tm.recommended_difficulty
                focus_reason = f'weak_topic:{weak_tm.topic_slug}'

    session, attempt = start_or_continue_session(
        user,
        mode=resolved_mode,
        topic_slug=target_topic,
        diagnosis_category=diagnosis_category,
        difficulty=difficulty,
    )

    related = find_related_problems(
        user,
        pattern_slugs=[diagnosis_category] if diagnosis_category else None,
        limit=limit,
    )

    return {
        'mode': resolved_mode,
        'focus_reason': focus_reason,
        'target_topic': target_topic or 'general',
        'misconception_slug': misconception_slug,
        'current_difficulty': session.current_difficulty,
        'session': {
            'id': session.id,
            'mode': session.mode,
            'independent_passes': session.independent_passes,
            'assisted_passes': session.assisted_passes,
        },
        'exercise': {
            'attempt_id': attempt.id,
            'exercise_type': attempt.exercise_type,
            'difficulty': attempt.difficulty,
            'prompt': attempt.prompt,
            'problem_id': attempt.problem_id,
        },
        'related_problems': related,
    }


def submit_deliberate_practice(
    user,
    attempt_id: int,
    answer_text: str,
    *,
    hints_used: int = 0,
) -> dict:
    """
    Evaluates a deliberate-practice attempt and updates TopicMastery spaced
    repetition only on independent success (assisted success never advances
    independent mastery intervals).
    """
    result = submit_exercise_answer(user, attempt_id, answer_text, hints_used=hints_used)
    session = ActiveLearningSession.objects.get(id=result['session_id'])

    if session.topic_slug:
        # Only independent passes count as 'passed=True' for spaced-repetition interval advancement
        tm = update_topic_mastery_on_submission(
            user,
            session.topic_slug,
            session.topic_slug,
            passed=result['is_independent'],
        )
        result['spaced_repetition_interval_days'] = tm.interval_days
        result['next_review_at'] = tm.next_review_at
    return result


def get_practice_history(user, mode: str = 'tutor', limit: int = 20) -> dict:
    resolved_mode = resolve_mode(mode)
    sessions = list(
        ActiveLearningSession.objects
        .filter(user=user, mode=resolved_mode)
        .order_by('-updated_at')[:10]
    )
    attempts = list(
        ActiveExerciseAttempt.objects
        .filter(user=user, session__mode=resolved_mode)
        .order_by('-created_at')[:limit]
    )
    return {
        'mode': resolved_mode,
        'sessions': [
            {
                'id': s.id,
                'topic_slug': s.topic_slug,
                'current_difficulty': s.current_difficulty,
                'exercises_completed': s.exercises_completed,
                'independent_passes': s.independent_passes,
                'assisted_passes': s.assisted_passes,
            }
            for s in sessions
        ],
        'recent_attempts': [
            {
                'id': a.id,
                'exercise_type': a.exercise_type,
                'difficulty': a.difficulty,
                'is_correct': a.is_correct,
                'is_independent': a.is_independent,
                'hints_used': a.hints_used,
                'reasoning_score': a.reasoning_score,
                'created_at': a.created_at,
            }
            for a in attempts
        ],
    }
