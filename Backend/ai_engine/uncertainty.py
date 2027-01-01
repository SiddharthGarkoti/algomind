"""
Confidence and Uncertainty Intelligence for MILO.
Detects ambiguous/insufficient input, distinguishes verified facts from
inferred conclusions and unknown information, detects conflicting evidence
across conversations and mode-isolated learner profiles, and prevents
low-confidence or conflicting conclusions from corrupting learner profiles.
"""
from .learner import resolve_mode
from .models import AIRequest, LearnerModeProfile

AMBIGUOUS_PHRASES = {
    'help', 'stuck', 'fix it', 'fix this', 'why', 'error', 'wrong',
    'not working', 'doesnt work', "doesn't work", 'explain', 'hint',
}


def detect_conflicting_evidence(
    user,
    mode: str,
    *,
    message: str = '',
    code: str = '',
    error_output: str = '',
    problem=None,
) -> list[str]:
    """Detects contradictions between user claims, code, errors, and mode profile."""
    conflicts: list[str] = []
    msg_lower = (message or '').lower()
    code_lower = (code or '').lower()
    err_lower = (error_output or '').lower()

    if ('no loop' in msg_lower or 'o(1)' in msg_lower) and ('for ' in code_lower or 'while ' in code_lower):
        conflicts.append('Message claims no loops / O(1), but submitted code contains loop constructs.')

    if ('passes' in msg_lower or 'no error' in msg_lower) and any(
        k in err_lower for k in ('error', 'exception', 'traceback', 'failed')
    ):
        conflicts.append('Message claims no errors, but error_output contains a failure trace.')

    if user is not None and getattr(user, 'pk', None):
        resolved_mode = resolve_mode(mode)
        profile = LearnerModeProfile.objects.filter(user=user, mode=resolved_mode).first()
        if profile and profile.demonstrated_abilities and err_lower:
            if any('syntax' in err_lower or 'indexerror' in err_lower for _ in [1]):
                if any('independent' in str(a.get('name', '')).lower() for a in profile.demonstrated_abilities):
                    conflicts.append(
                        f'Current runtime/syntax error conflicts with prior independent mastery in {resolved_mode} mode.'
                    )

        if problem is not None:
            last_req = (
                AIRequest.objects
                .filter(user=user, problem=problem)
                .order_by('-created_at')
                .first()
            )
            if last_req and 'python' in (last_req.user_input or '').lower() and 'java' in msg_lower and 'python' not in msg_lower:
                conflicts.append('Language switched from Python in prior turn to Java without context.')

    return conflicts


def compute_evidence_confidence(
    *,
    message: str = '',
    code: str = '',
    error_output: str = '',
    problem=None,
    conflicts: list[str] | None = None,
) -> float:
    """
    Evidence-based confidence calculation (never trusts LLM self-reported confidence).
    """
    score = 0.15
    if (error_output or '').strip():
        score += 0.35
    if (code or '').strip():
        score += 0.25
    if problem is not None:
        score += 0.15

    words = [w for w in (message or '').strip().split() if w]
    cleaned_msg = (message or '').strip().lower()
    if len(words) >= 4 and len(cleaned_msg) >= 18 and cleaned_msg not in AMBIGUOUS_PHRASES:
        score += 0.20

    if conflicts:
        score -= 0.25

    return round(max(0.05, min(0.95, score)), 3)


def assess_input_uncertainty(
    user,
    mode: str,
    *,
    message: str = '',
    code: str = '',
    error_output: str = '',
    problem=None,
) -> dict:
    """
    Classifies epistemic status ('verified' | 'inferred' | 'unknown'),
    uncertainty_level ('low' | 'medium' | 'high'), conflicts, and whether
    targeted clarification is strictly necessary.
    """
    conflicts = detect_conflicting_evidence(
        user, mode, message=message, code=code, error_output=error_output, problem=problem
    )
    evidence_conf = compute_evidence_confidence(
        message=message, code=code, error_output=error_output, problem=problem, conflicts=conflicts
    )

    has_verified_signal = bool((error_output or '').strip() or (code or '').strip())
    cleaned_msg = (message or '').strip().lower()
    is_ambiguous_phrase = cleaned_msg in AMBIGUOUS_PHRASES or len(cleaned_msg.split()) < 3

    if not has_verified_signal and is_ambiguous_phrase:
        epistemic_status = 'unknown'
        uncertainty_level = 'high'
        needs_clarification = True
    elif evidence_conf >= 0.75 and has_verified_signal and not conflicts:
        epistemic_status = 'verified'
        uncertainty_level = 'low'
        needs_clarification = False
    elif evidence_conf < 0.45 or (conflicts and not has_verified_signal):
        epistemic_status = 'unknown'
        uncertainty_level = 'high'
        needs_clarification = True
    else:
        epistemic_status = 'inferred'
        uncertainty_level = 'medium'
        needs_clarification = False

    clarifications: list[str] = []
    if needs_clarification:
        if not (code or '').strip():
            clarifications.append('Please share your current code snippet or the step where you are stuck.')
        if not (error_output or '').strip():
            clarifications.append('What error message or unexpected output did you observe?')
        if conflicts:
            clarifications.append(f'Clarify this discrepancy: {conflicts[0]}')

    return {
        'epistemic_status': epistemic_status,
        'uncertainty_level': uncertainty_level,
        'evidence_confidence': evidence_conf,
        'needs_clarification': needs_clarification,
        'clarification_questions': clarifications[:2],
        'has_conflict': bool(conflicts),
        'conflicts': conflicts,
        'allow_profile_update': bool(evidence_conf >= 0.55 and not conflicts and epistemic_status != 'unknown'),
    }
