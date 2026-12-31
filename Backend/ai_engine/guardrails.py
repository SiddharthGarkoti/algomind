import logging
import re

logger = logging.getLogger('ai_engine')

_FENCED_CODE_RE = re.compile(r'```[\s\S]*?```', re.MULTILINE)
_SOLUTION_FUNC_RE = re.compile(
    r'\b(def\s+\w+\s*\(|class\s+Solution\b|function\s+\w+\s*\(|public\s+[\w<>]+\s+\w+\s*\()',
    re.IGNORECASE,
)

GUARDED_NO_SOLUTION_MODES = {'hint', 'mock_interview'}


def validate_tutoring_response(request_type: str, text: str) -> tuple[str, bool]:
    """
    Programmatic guardrail for MILO responses:
    - Rejects empty/malformed output with a safe fallback.
    - In progressive-guidance modes ('hint', 'mock_interview'), strips large code blocks
      or full-solution definitions so MILO never spoils the problem.
    Returns (validated_text, was_modified).
    """
    cleaned = (text or '').strip()
    if not cleaned:
        return (
            'Let us break this down step by step: what is the brute-force approach, and what bottleneck makes it slow?',
            True,
        )

    if request_type in GUARDED_NO_SOLUTION_MODES:
        blocks = _FENCED_CODE_RE.findall(cleaned)
        leaked = any(
            len(b.splitlines()) > 6 or _SOLUTION_FUNC_RE.search(b)
            for b in blocks
        )
        if leaked:
            logger.warning('Tutoring guardrail redacted full-code leak in mode=%s', request_type)
            stripped = _FENCED_CODE_RE.sub(
                '[code redacted to preserve guided learning — focus on the core invariant above]',
                cleaned,
            ).strip()
            return stripped, True

    return cleaned, False
