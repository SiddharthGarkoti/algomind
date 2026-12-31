"""
Teaching Strategy Engine for MILO.
Selects an explainable, mode-consistent teaching strategy from:
  - LearnerModeProfile (mode-isolated progress & recurring mistakes)
  - ProblemDiagnosis (deterministic/structured root cause)
  - Prior conversation turns on the active problem (progressive hint escalation)
  - Problem difficulty
"""
from .learner import get_or_create_mode_profile, resolve_mode
from .models import AIRequest

TEACHING_STRATEGIES = (
    'progressive_hint',
    'socratic_question',
    'concept_explanation',
    'debugging_guidance',
    'algorithm_walkthrough',
    'counterexample',
    'complexity_analysis',
)

STRATEGY_DIRECTIVES = {
    'progressive_hint': (
        'Deliver a concise progressive hint (Level {hint_level}/3) that nudges the learner '
        'toward the next invariant without revealing complete code.'
    ),
    'socratic_question': (
        'Ask 1-2 targeted Socratic questions about constraints, base cases, or bottlenecks '
        'to guide the learner to discover the gap themselves.'
    ),
    'concept_explanation': (
        'Explain the underlying data-structure or algorithmic concept at {depth} depth '
        'with a brief concrete example, avoiding full problem code.'
    ),
    'debugging_guidance': (
        'Pinpoint the root-cause bug location and why it fails without rewriting the full solution.'
    ),
    'algorithm_walkthrough': (
        'Walk through the step-by-step algorithmic state transitions at {depth} depth '
        'using a small dry-run example.'
    ),
    'counterexample': (
        'Provide a minimal failing counterexample (e.g. empty, duplicate, or boundary input) '
        'and ask the learner to trace why their logic breaks on it.'
    ),
    'complexity_analysis': (
        'Analyze exact Time and Space Big-O complexity, identify the bottleneck operation, '
        'and state the target complexity bound implied by the constraints.'
    ),
}


def _compute_explanation_depth(progress_score: float) -> str:
    if progress_score < 0.35:
        return 'foundational'
    if progress_score <= 0.70:
        return 'intermediate'
    return 'advanced'


def _compute_hint_level(user, problem, mode: str) -> int:
    if user is None or not getattr(user, 'pk', None):
        return 1
    qs = AIRequest.objects.filter(user=user, request_type__in=('hint', 'tutor', mode))
    if problem is not None:
        qs = qs.filter(problem=problem)
    prior_count = qs.count()
    return min(3, prior_count + 1)


def select_teaching_strategy(
    user,
    mode: str,
    *,
    diagnosis: dict | None = None,
    problem=None,
    message: str = '',
    explicit_solution_request: bool = False,
) -> dict:
    """
    Deterministically selects a structured teaching strategy decision.
    Separates pedagogical decision-making from LLM text generation.
    """
    resolved_mode = resolve_mode(mode)
    profile = get_or_create_mode_profile(user, resolved_mode) if (user and getattr(user, 'pk', None)) else None
    progress = profile.progress_score if profile else 0.0
    depth = _compute_explanation_depth(progress)
    hint_level = _compute_hint_level(user, problem, resolved_mode)

    diag = diagnosis or {}
    category = diag.get('category', '')
    sufficient = diag.get('sufficient_evidence', True)
    needs_clarification = bool(diag.get('needs_clarification', False))
    uncertainty_level = diag.get('uncertainty_level', 'low')
    has_conflict = bool(diag.get('has_conflict', False))
    is_recurring = bool(diag.get('is_recurring_misconception', False))

    if needs_clarification or not sufficient or category == 'insufficient_evidence':
        strategy = 'socratic_question'
        reason = 'Insufficient evidence or high uncertainty; ask targeted clarification.'
    elif resolved_mode == 'mock_interview':
        if category == 'edge_case':
            strategy = 'counterexample'
            reason = 'Mock interview edge-case gap detected; probe with a failing test case.'
        elif category == 'complexity':
            strategy = 'complexity_analysis'
            reason = 'Mock interview complexity check needed.'
        else:
            strategy = 'socratic_question'
            reason = 'Mock interview mode enforces Socratic interviewer probing.'
    elif category == 'edge_case':
        strategy = 'counterexample'
        reason = 'Edge-case / boundary failure diagnosed; use a minimal counterexample.'
    elif category == 'complexity' or resolved_mode == 'analysis':
        if category == 'algorithmic' and resolved_mode == 'analysis':
            strategy = 'algorithm_walkthrough'
            reason = 'Analysis mode with algorithmic issue; walk through state invariants.'
        else:
            strategy = 'complexity_analysis'
            reason = 'Complexity bottleneck or analysis mode selected.'
    elif category == 'implementation' or resolved_mode == 'debug':
        strategy = 'debugging_guidance'
        reason = 'Implementation/runtime issue or debug mode selected.'
    elif category == 'conceptual':
        strategy = 'concept_explanation'
        reason = 'Conceptual gap diagnosed; clarify core definition before coding.'
    elif category == 'pattern_recognition':
        strategy = 'algorithm_walkthrough' if hint_level >= 3 else 'progressive_hint'
        reason = f'Pattern-recognition blocker at hint level {hint_level}.'
    elif category == 'algorithmic':
        strategy = 'algorithm_walkthrough' if is_recurring or hint_level >= 2 else 'progressive_hint'
        reason = 'Algorithmic state-transition gap diagnosed.'
    elif resolved_mode == 'coach':
        strategy = 'concept_explanation'
        reason = 'Coach mode focuses on pattern & study guidance.'
    else:
        strategy = 'progressive_hint'
        reason = f'Default progressive guidance at hint level {hint_level}.'

    experiment_validated = False
    if not needs_clarification and sufficient:
        from .experiments import get_validated_strategy_for_weakness
        validated_strat = get_validated_strategy_for_weakness(resolved_mode, category)
        if validated_strat in STRATEGY_DIRECTIVES and validated_strat != strategy:
            strategy = validated_strat
            experiment_validated = True
            reason = f'Adopted validated experiment winner ({validated_strat}) for {resolved_mode}.'

    # Cap token budget by strategy and depth to prevent verbose/repetitive answers
    max_tokens = 450 if strategy in ('socratic_question', 'counterexample', 'progressive_hint') else 750
    if depth == 'advanced' and max_tokens > 450:
        max_tokens = 600

    # Never reveal full solutions prematurely in guided modes
    allow_full_solution = bool(
        explicit_solution_request and resolved_mode == 'analysis' and progress >= 0.5
    )

    directive_tpl = STRATEGY_DIRECTIVES[strategy]
    directive = directive_tpl.format(hint_level=hint_level, depth=depth)
    if is_recurring:
        directive += ' Address this recurring misconception directly and concisely.'

    remediation_guidance = ''
    matched_misc = diag.get('matched_misconception')
    if matched_misc and matched_misc.get('corrective_approach'):
        remediation_guidance = matched_misc['corrective_approach']
    elif user and getattr(user, 'pk', None):
        from .models import LearnerMisconception
        active_misc = (
            LearnerMisconception.objects
            .filter(user=user, mode=resolved_mode, status__in=('active', 'remediated'))
            .select_related('misconception')
            .first()
        )
        if active_misc:
            remediation_guidance = active_misc.misconception.corrective_approach

    if remediation_guidance:
        directive += f' Remediation focus: {remediation_guidance}'
    if uncertainty_level == 'medium' or has_conflict:
        directive += ' Acknowledge uncertainty explicitly and distinguish verified facts from inferred assumptions.'

    return {
        'mode': resolved_mode,
        'strategy': strategy,
        'hint_level': hint_level,
        'explanation_depth': depth,
        'allow_full_solution': allow_full_solution,
        'max_tokens': max_tokens,
        'is_recurring_misconception': is_recurring,
        'diagnosis_category': category or 'none',
        'uncertainty_level': uncertainty_level,
        'needs_clarification': needs_clarification,
        'experiment_validated': experiment_validated,
        'remediation_guidance': remediation_guidance,
        'directive': directive,
        'reason': reason,
    }
