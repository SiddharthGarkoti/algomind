import hashlib
import json
import logging
import re
from django.core.cache import cache

from .context import build_messages
from .guardrails import validate_tutoring_response
from .prompts import PLACEHOLDER_RESPONSES, PROMPT_VERSION
from .providers import AIResult, execute_with_fallback

logger = logging.getLogger('ai_engine')

EXPLAIN_CACHE_TTL_SECONDS = 300


def _validate_plan_payload(data: dict) -> dict | None:
    """Validate structured AI plan JSON before returning to clients."""
    if not isinstance(data, dict):
        return None
    topics = data.get('topics')
    if not isinstance(topics, list) or not topics:
        return None
    for t in topics:
        if not isinstance(t, dict) or not t.get('name'):
            return None
    try:
        daily_goal = int(data.get('daily_goal', 3))
    except (TypeError, ValueError):
        return None
    return {
        'daily_goal': max(1, min(daily_goal, 20)),
        'theory_focus': str(data.get('theory_focus') or 'Focus on core patterns and complexity analysis.'),
        'topics': [
            {
                'name': str(t['name']),
                'priority': t.get('priority') if t.get('priority') in ('high', 'medium', 'low') else 'medium',
                'reason': str(t.get('reason') or 'Recommended practice topic.'),
                'suggested_count': max(1, min(int(t.get('suggested_count', 5) or 5), 30)),
            }
            for t in topics[:6]
        ],
        'message': str(data.get('message') or 'Stay consistent — small daily progress compounds quickly!'),
    }


def call_ai_structured(
    request_type: str,
    user_input: str,
    problem=None,
    user=None,
    is_pro: bool = False,
    code: str = '',
    language: str = '',
    error_output: str = '',
) -> AIResult:
    """
    Orchestrates diagnosis, teaching-strategy selection, context assembly,
    optional caching for stateless explain queries, provider fallback, and guardrails.
    """
    strategy_decision = None
    if user is not None and getattr(user, 'pk', None):
        from .diagnosis import diagnose_learner_struggle
        from .strategy import select_teaching_strategy
        diag = diagnose_learner_struggle(
            user,
            request_type,
            message=user_input,
            code=code,
            error_output=error_output,
            problem=problem,
            use_llm=False,
            update_profile=False,
        )
        strategy_decision = select_teaching_strategy(
            user,
            request_type,
            diagnosis=diag,
            problem=problem,
            message=user_input,
        )

    messages = build_messages(
        request_type,
        user_input,
        problem=problem,
        user=user,
        is_pro=is_pro,
        code=code,
        language=language,
        error_output=error_output,
        strategy_directive=strategy_decision['directive'] if strategy_decision else '',
    )

    # Safe short-TTL cache only for stateless single-turn 'explain' queries
    cache_key = None
    if request_type == 'explain' and len(messages) == 2:
        digest = hashlib.sha256(
            f"{PROMPT_VERSION}:{is_pro}:{getattr(problem, 'id', 0)}:{user_input.strip().lower()}".encode('utf-8')
        ).hexdigest()[:24]
        cache_key = f'ai_explain_v1:{digest}'
        cached_text = cache.get(cache_key)
        if isinstance(cached_text, str) and cached_text:
            return AIResult(text=cached_text, provider='cache', model='cache', status='success')

    max_tokens = 1200 if is_pro else (strategy_decision['max_tokens'] if strategy_decision else 800)
    result = execute_with_fallback(
        messages,
        is_pro=is_pro,
        max_tokens=max_tokens,
        temperature=0.6 if is_pro else 0.7,
    )

    if result is None:
        placeholder = PLACEHOLDER_RESPONSES.get(
            request_type,
            'MILO is not configured yet. Add GEMINI_API_KEY or GROQ_API_KEY to Backend/.env to enable it.',
        )
        return AIResult(text=placeholder, provider='placeholder', model='none', status='placeholder')

    validated_text, _ = validate_tutoring_response(request_type, result.text)
    result.text = validated_text

    if cache_key and result.text:
        cache.set(cache_key, result.text, timeout=EXPLAIN_CACHE_TTL_SECONDS)

    return result


def call_ai(request_type: str, user_input: str, problem=None, user=None) -> str:
    return call_ai_structured(request_type, user_input, problem=problem, user=user, is_pro=False).text


def call_ai_pro(request_type: str, user_input: str, problem=None, user=None) -> str:
    return call_ai_structured(request_type, user_input, problem=problem, user=user, is_pro=True).text


# ── Plan Generation ───────────────────────────────────────────────────────────

def generate_plan(weak_areas: list, intensity: str, user_stats: dict) -> dict:
    """
    Generate a personalised study plan using AI based on the user's weak areas.
    Validates structured JSON output and falls back cleanly on error.
    """
    weak_names = ', '.join(t['topic_name'] for t in weak_areas[:5]) if weak_areas else 'General DSA'

    prompt = f"""
You are an expert DSA coach. Generate a personalised study plan.

User profile:
- Problems solved: {user_stats.get('total_solved', 0)} (Easy: {user_stats.get('easy_solved', 0)}, Medium: {user_stats.get('medium_solved', 0)}, Hard: {user_stats.get('hard_solved', 0)})
- Rating: {user_stats.get('rating', 0)}
- Weak areas (prioritise these): {weak_names}
- Study intensity: {intensity}

Return a JSON object (no markdown, raw JSON only) with these keys:
{{
  "daily_goal": <number of problems per day>,
  "theory_focus": "<one concise sentence on what theory to study this week>",
  "topics": [
    {{"name": "<topic>", "priority": "high|medium|low", "reason": "<one short sentence>", "suggested_count": <number>}}
  ],
  "message": "<one motivating 1-2 sentence coaching message>"
}}
Include 3-6 topics. Prioritise the weak areas but also include 1 strength for reinforcement.
"""

    try:
        raw = call_ai('explain', prompt)
        cleaned = re.sub(r'^```[a-z]*\n?|```$', '', raw.strip(), flags=re.MULTILINE).strip()
        parsed = json.loads(cleaned)
        validated = _validate_plan_payload(parsed)
        if validated is not None:
            return validated
        logger.warning('AI generate_plan returned invalid schema; using fallback plan.')
    except Exception as exc:
        logger.warning('AI generate_plan failed (%s); using fallback plan.', exc)

    topics = [
        {'name': t['topic_name'], 'priority': 'high', 'reason': 'Identified as weak area.', 'suggested_count': 5}
        for t in weak_areas[:3]
    ]
    if not topics:
        topics = [{'name': 'Arrays', 'priority': 'high', 'reason': 'Foundational topic.', 'suggested_count': 5}]
    return {
        'daily_goal': {'Light': 2, 'Balanced': 3, 'Intense': 5}.get(intensity, 3),
        'theory_focus': 'Focus on understanding time and space complexity before coding.',
        'topics': topics,
        'message': f'Your {intensity} plan is ready — focus on {topics[0]["name"]} first!',
    }
