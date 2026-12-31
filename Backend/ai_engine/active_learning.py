"""
Active Learning Engine for MILO.
Verifies independent conceptual application through interactive questions,
code tracing, modified problems, and independent exercises; distinguishes
independent vs assisted success; and adapts difficulty from actual performance.
"""
from django.db import transaction
from django.utils import timezone

from dsa.models import Problem
from .learner import get_or_create_mode_profile, record_learner_observation, resolve_mode
from .models import ActiveExerciseAttempt, ActiveLearningSession

DIFFICULTY_ORDER = ('easy', 'medium', 'hard')
EXERCISE_ROTATION = (
    'interactive_question',
    'code_tracing',
    'modified_problem',
    'independent_exercise',
)


def _step_difficulty(current: str, direction: int) -> str:
    idx = DIFFICULTY_ORDER.index(current) if current in DIFFICULTY_ORDER else 0
    next_idx = max(0, min(len(DIFFICULTY_ORDER) - 1, idx + direction))
    return DIFFICULTY_ORDER[next_idx]


def _pick_exercise_blueprint(
    user,
    session: ActiveLearningSession,
    seen_problem_ids: set[int],
    seen_prompts: set[str],
) -> dict:
    """Selects a non-repeating exercise aligned to diagnosed weakness & difficulty."""
    topic = session.topic_slug or 'arrays'
    cat = session.diagnosis_category or 'algorithmic'
    diff = session.current_difficulty

    # Prefer unseen active Problem matching topic & difficulty for independent_exercise / modified_problem
    candidate = None
    if topic:
        candidate = (
            Problem.objects
            .filter(is_active=True, difficulty=diff, tags__name__iexact=topic)
            .exclude(id__in=seen_problem_ids)
            .order_by('id')
            .first()
        )
    if candidate is None:
        candidate = (
            Problem.objects
            .filter(is_active=True, difficulty=diff)
            .exclude(id__in=seen_problem_ids)
            .order_by('id')
            .first()
        )

    step = session.attempts.count()
    ex_type = EXERCISE_ROTATION[step % len(EXERCISE_ROTATION)]

    if ex_type == 'code_tracing':
        prompt = (
            f"[Code Tracing | {diff}] Trace `i=0, total=0` on `nums=[2, -1, 3]` for "
            f"`for i in range(len(nums)): total += nums[i]`. What is the final `total` and "
            f"what happens if `nums` is empty? (Focus: {topic}, {cat})"
        )
        key_points = ['4', 'empty']
        if prompt in seen_prompts:
            prompt = f"[Code Tracing | {diff}] Trace `l=0, r=len(a)-1` binary search on `a=[1,3,5]` for `target=4`. What are `l` and `r` at termination?"
            key_points = ['l', 'r', 'terminate']
        return {'exercise_type': ex_type, 'prompt': prompt, 'expected_key_points': key_points, 'problem': None}

    if ex_type == 'modified_problem':
        base_title = candidate.title if candidate else topic.title()
        prompt = (
            f"[Modified Problem | {diff}] Given `{base_title}`, suppose the input may contain "
            f"negative numbers or duplicates. State the invariant change needed and its Time/Space complexity."
        )
        key_points = ['invariant', 'O(']
        return {'exercise_type': ex_type, 'prompt': prompt, 'expected_key_points': key_points, 'problem': candidate}

    if ex_type == 'independent_exercise' and candidate is not None:
        prompt = (
            f"[Independent Exercise | {diff}] Solve `{candidate.title}` without hints: "
            f"state your approach, key edge cases, and Big-O complexity."
        )
        key_points = ['O(', 'edge']
        return {'exercise_type': ex_type, 'prompt': prompt, 'expected_key_points': key_points, 'problem': candidate}

    # interactive_question (or fallback)
    prompt = (
        f"[Interactive Check | {diff}] For `{topic}` ({cat}), why does a brute-force nested scan "
        f"fail on n=10^5, and which data structure or invariant reduces it?"
    )
    if prompt in seen_prompts:
        prompt = f"[Interactive Check | {diff}] Name two boundary edge cases for `{topic}` and how your base case handles each."
        key_points = ['empty', 'base']
    else:
        key_points = ['O(', '10^5']
    return {'exercise_type': 'interactive_question', 'prompt': prompt, 'expected_key_points': key_points, 'problem': candidate}


def start_or_continue_session(
    user,
    *,
    mode: str = 'tutor',
    topic_slug: str = '',
    diagnosis_category: str = '',
    difficulty: str | None = None,
) -> tuple[ActiveLearningSession, ActiveExerciseAttempt]:
    """
    Starts or resumes an ActiveLearningSession for (user, mode, topic_slug)
    and returns the current or next non-repeating ActiveExerciseAttempt.
    """
    resolved_mode = resolve_mode(mode)
    profile = get_or_create_mode_profile(user, resolved_mode)

    if difficulty not in DIFFICULTY_ORDER:
        if profile.progress_score < 0.35:
            difficulty = 'easy'
        elif profile.progress_score <= 0.70:
            difficulty = 'medium'
        else:
            difficulty = 'hard'

    with transaction.atomic():
        session = (
            ActiveLearningSession.objects
            .select_for_update()
            .filter(user=user, mode=resolved_mode, status='active', topic_slug=topic_slug)
            .first()
        )
        if session is None:
            session = ActiveLearningSession.objects.create(
                user=user,
                mode=resolved_mode,
                topic_slug=topic_slug,
                diagnosis_category=diagnosis_category,
                current_difficulty=difficulty,
            )

        # Reuse unfinished attempt if present
        open_attempt = session.attempts.filter(is_correct__isnull=True).first()
        if open_attempt is not None:
            return session, open_attempt

        seen_problem_ids = set(
            ActiveExerciseAttempt.objects
            .filter(user=user, problem_id__isnull=False)
            .values_list('problem_id', flat=True)
        )
        seen_prompts = set(
            ActiveExerciseAttempt.objects
            .filter(session=session)
            .values_list('prompt', flat=True)
        )
        bp = _pick_exercise_blueprint(user, session, seen_problem_ids, seen_prompts)
        attempt = ActiveExerciseAttempt.objects.create(
            session=session,
            user=user,
            problem=bp['problem'],
            exercise_type=bp['exercise_type'],
            difficulty=session.current_difficulty,
            prompt=bp['prompt'],
            expected_key_points=bp['expected_key_points'],
        )
        return session, attempt


def _evaluate_answer(answer_text: str, key_points: list[str]) -> tuple[bool, float, str]:
    cleaned = (answer_text or '').strip()
    lower = cleaned.lower()
    if not key_points:
        passed = len(cleaned.split()) >= 5
        score = 0.8 if passed else 0.2
        return passed, score, 'Good reasoning.' if passed else 'Please provide a more complete explanation.'

    hits = sum(1 for kp in key_points if str(kp).lower() in lower)
    ratio = hits / len(key_points)
    length_bonus = 0.2 if len(cleaned.split()) >= 6 else 0.0
    score = round(min(1.0, 0.8 * ratio + length_bonus), 3)
    passed = hits >= max(1, (len(key_points) + 1) // 2) and len(cleaned) >= 6
    if passed:
        feedback = 'Correct — your reasoning covers the key invariant and edge cases.'
    else:
        missing = [kp for kp in key_points if str(kp).lower() not in lower]
        feedback = f'Incomplete reasoning: address {", ".join(missing[:2])} and re-verify.'
    return passed, score, feedback


def submit_exercise_answer(
    user,
    attempt_id: int,
    answer_text: str,
    *,
    hints_used: int = 0,
) -> dict:
    """
    Evaluates an ActiveExerciseAttempt, distinguishes independent vs assisted success,
    updates LearnerModeProfile with verified assessment evidence, and adapts difficulty.
    """
    cleaned = (answer_text or '').strip()
    if not cleaned:
        raise ValueError('Answer cannot be empty.')

    with transaction.atomic():
        attempt = (
            ActiveExerciseAttempt.objects
            .select_for_update()
            .filter(id=attempt_id, user=user)
            .first()
        )
        if attempt is None:
            raise LookupError('Exercise attempt not found.')

        session = ActiveLearningSession.objects.select_for_update().get(id=attempt.session_id)
        attempt.attempts_count += 1
        attempt.hints_used = max(attempt.hints_used, int(hints_used or 0))
        attempt.user_answer = cleaned

        passed, reasoning_score, feedback = _evaluate_answer(cleaned, attempt.expected_key_points)
        is_independent = bool(passed and attempt.hints_used == 0 and attempt.attempts_count == 1)

        attempt.is_correct = passed
        attempt.is_independent = is_independent
        attempt.reasoning_score = reasoning_score
        attempt.feedback = feedback
        if passed:
            attempt.completed_at = timezone.now()
        attempt.save()

        session.exercises_completed += 1 if passed else 0
        if is_independent:
            session.independent_passes += 1
            if session.independent_passes % 2 == 0:
                session.current_difficulty = _step_difficulty(session.current_difficulty, +1)
        elif passed:
            session.assisted_passes += 1
        else:
            if attempt.attempts_count >= 2:
                session.current_difficulty = _step_difficulty(session.current_difficulty, -1)
        session.save()

        # Update mode-specific LearnerModeProfile outside self-reports
        idemp = f'active_attempt:{attempt.id}:{attempt.attempts_count}'
        if is_independent:
            record_learner_observation(
                user,
                session.mode,
                evidence_type='verified_assessment',
                topic_slug=session.topic_slug or attempt.exercise_type,
                ability=f'Independent {attempt.exercise_type} ({attempt.difficulty})',
                progress_delta=0.15,
                confidence=0.95,
                idempotency_key=idemp,
            )
        elif passed:
            record_learner_observation(
                user,
                session.mode,
                evidence_type='interaction',
                topic_slug=session.topic_slug or attempt.exercise_type,
                ability=f'Assisted {attempt.exercise_type}',
                progress_delta=0.05,
                confidence=0.70,
                idempotency_key=idemp,
            )
        else:
            record_learner_observation(
                user,
                session.mode,
                evidence_type='verified_assessment',
                topic_slug=session.topic_slug or attempt.exercise_type,
                gap=session.topic_slug or session.diagnosis_category or attempt.exercise_type,
                mistake=f'Failed {attempt.exercise_type} ({attempt.difficulty})',
                progress_delta=0.0,
                confidence=0.90,
                idempotency_key=idemp,
            )

        from .misconceptions import verify_misconception_remediation
        verify_misconception_remediation(
            user,
            session.mode,
            topic_slug=session.topic_slug,
            passed_independently=is_independent,
        )

    return {
        'session_id': session.id,
        'attempt_id': attempt.id,
        'is_correct': passed,
        'is_independent': is_independent,
        'reasoning_score': reasoning_score,
        'feedback': feedback,
        'hints_used': attempt.hints_used,
        'attempts_count': attempt.attempts_count,
        'current_difficulty': session.current_difficulty,
        'independent_passes': session.independent_passes,
        'assisted_passes': session.assisted_passes,
    }
