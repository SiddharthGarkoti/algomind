from .models import AIRequest
from .prompts import get_system_prompt

PRO_DIRECTIVE = (
    "\n\n[PRO TIER DIRECTIVE: Provide deep algorithmic mentorship. "
    "Formulate explicit time and space invariants (recurrence or space bounds), "
    "and formulate 2 critical boundary/edge cases for the user to verify against, "
    "without disclosing the final source code.]"
)


def estimate_tokens(text: str) -> int:
    """Lightweight char-based token approximation (~4 chars/token)."""
    return max(1, len(text or '') // 4)


def _format_learner_summary(user, request_type: str = 'hint') -> str:
    if user is None or not getattr(user, 'pk', None):
        return ''
    rating = getattr(user, 'rating', 1000)
    level = getattr(user, 'level', 1)
    summary = f"Rating {rating}, Level {level}"
    try:
        from .learner import get_mode_context_summary
        mode_summary = get_mode_context_summary(user, request_type)
        if mode_summary:
            summary += f"; {mode_summary}"
    except Exception:
        pass
    try:
        from analytics.models import TopicMastery
        weak = list(
            TopicMastery.objects.filter(user=user)
            .order_by('mastery_score', '-failed_count')[:2]
        )
        if weak:
            topics_str = ', '.join(
                f"{w.topic_name} ({w.recommended_difficulty})" for w in weak
            )
            summary += f"; Focus topics: {topics_str}"
    except Exception:
        pass
    return summary


def build_messages(
    request_type: str,
    user_input: str,
    *,
    problem=None,
    user=None,
    is_pro: bool = False,
    code: str = '',
    language: str = '',
    error_output: str = '',
    strategy_directive: str = '',
    max_history_turns: int = 4,
    max_context_chars: int = 6000,
) -> list[dict]:
    """
    Assembles a bounded multi-turn message list:
    - System prompt (with problem statement, constraints, examples, and mode-isolated learner profile)
    - Recent user-isolated conversation turns for the same problem
    - Current user message (with optional user code, runtime error, and teaching strategy directive)
    """
    learner_summary = _format_learner_summary(user, request_type=request_type)
    system_prompt = get_system_prompt(request_type, problem=problem, learner_summary=learner_summary)
    if strategy_directive:
        system_prompt += f"\n\nTeaching Strategy: {strategy_directive}"

    extra_parts = []
    if code:
        lang_label = language or 'code'
        extra_parts.append(f"\n\n[Student {lang_label}]:\n```{language}\n{code[:2000]}\n```")
    if error_output:
        extra_parts.append(f"\n\n[Observed Error/Output]:\n{error_output[:600]}")

    current_content = f"{user_input}{''.join(extra_parts)}"
    if is_pro:
        current_content = f"{current_content}{PRO_DIRECTIVE}"

    budget = max(500, max_context_chars - len(system_prompt) - len(current_content))
    history_messages: list[dict] = []

    if user is not None and getattr(user, 'pk', None) and max_history_turns > 0:
        qs = AIRequest.objects.filter(user=user)
        if problem is not None:
            qs = qs.filter(problem=problem)
        else:
            qs = qs.filter(problem__isnull=True)

        recent = list(qs.order_by('-created_at')[:max_history_turns])
        selected_pairs: list[tuple[str, str]] = []
        used = 0
        for item in recent:
            pair_len = len(item.user_input or '') + len(item.ai_response or '')
            if used + pair_len > budget:
                break
            used += pair_len
            selected_pairs.append((item.user_input, item.ai_response))

        for u_msg, a_msg in reversed(selected_pairs):
            history_messages.append({'role': 'user', 'content': u_msg})
            history_messages.append({'role': 'assistant', 'content': a_msg})

    return [
        {'role': 'system', 'content': system_prompt},
        *history_messages,
        {'role': 'user', 'content': current_content},
    ]
