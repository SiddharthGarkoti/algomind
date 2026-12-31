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


def build_messages(
    request_type: str,
    user_input: str,
    *,
    problem=None,
    user=None,
    is_pro: bool = False,
    max_history_turns: int = 4,
    max_context_chars: int = 6000,
) -> list[dict]:
    """
    Assembles a bounded multi-turn message list:
    - System prompt (with problem context if provided)
    - Recent user-isolated conversation turns for the same problem (if user is authenticated)
    - Current user message (with Pro directive if applicable)
    """
    system_prompt = get_system_prompt(request_type, problem)
    current_content = f'{user_input}{PRO_DIRECTIVE}' if is_pro else user_input

    budget = max(500, max_context_chars - len(system_prompt) - len(current_content))
    history_messages: list[dict] = []

    if user is not None and getattr(user, 'pk', None) and max_history_turns > 0:
        qs = AIRequest.objects.filter(user=user)
        if problem is not None:
            qs = qs.filter(problem=problem)
        else:
            qs = qs.filter(problem__isnull=True)

        recent = list(qs.order_by('-created_at')[:max_history_turns])
        # Oldest-first while respecting character/token budget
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
