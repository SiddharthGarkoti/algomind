"""
Problem Diagnosis Engine for MILO.
Classifies learner struggles into root-cause categories across all 5 MILO modes,
distinguishes root causes from symptoms, guards against insufficient evidence,
and updates LearnerModeProfile only when evidence thresholds are met.
"""
import hashlib
import json
import logging
import re
from django.core.cache import cache

from .learner import get_or_create_mode_profile, record_learner_observation, resolve_mode
from .providers import execute_with_fallback

logger = logging.getLogger('ai_engine')

DIAGNOSIS_CATEGORIES = (
    'conceptual',
    'pattern_recognition',
    'algorithmic',
    'implementation',
    'edge_case',
    'complexity',
)

MIN_EVIDENCE_CONFIDENCE_TO_UPDATE = 0.55
DIAGNOSIS_CACHE_TTL_SECONDS = 300

MODE_DIAGNOSIS_FOCUS = {
    'tutor':          'Focus on conceptual misunderstandings and pattern-recognition blockers without spoiling the solution.',
    'debug':          'Distinguish runtime/syntax symptoms from implementation, off-by-one, edge-case, or complexity root causes.',
    'analysis':       'Focus on algorithmic invariants, asymptotic time/space complexity, and correctness proofs.',
    'coach':          'Identify recurring cross-problem conceptual or pattern gaps affecting study consistency.',
    'mock_interview': 'Evaluate problem framing, constraint/edge-case coverage, and complexity trade-offs.',
}


def _has_sufficient_evidence(message: str, code: str, error_output: str) -> bool:
    if (code or '').strip() or (error_output or '').strip():
        return True
    words = [w for w in (message or '').strip().split() if w]
    return len(words) >= 4 and len((message or '').strip()) >= 18


def _heuristic_diagnose(
    mode: str,
    *,
    message: str = '',
    code: str = '',
    error_output: str = '',
    problem=None,
) -> dict:
    """Deterministic root-cause & symptom classifier used as baseline and LLM fallback."""
    combined = f"{message}\n{error_output}\n{code}".lower()

    if not _has_sufficient_evidence(message, code, error_output):
        return {
            'category': 'insufficient_evidence',
            'symptom': 'User reported difficulty without code, error output, or specific problem details.',
            'root_cause': 'Insufficient diagnostic evidence to determine the underlying mistake.',
            'evidence': ['No code snippet or error trace provided', 'Message too brief for root-cause attribution'],
            'confidence': 0.25,
            'sufficient_evidence': False,
            'recommended_next_step': 'Share your current code attempt, the failing test case, or which step of the approach feels unclear.',
            'source': 'heuristic',
        }

    # 1. Complexity mistakes (symptom: TLE / slow -> root cause: quadratic scan / suboptimal lookup)
    if any(k in combined for k in ('time limit', 'tle', 'too slow', 'o(n^2)', 'o(n²)', 'nested loop', '10^5')):
        return {
            'category': 'complexity',
            'symptom': 'Time Limit Exceeded or slow execution on larger inputs.',
            'root_cause': 'Suboptimal asymptotic time complexity (likely linear/quadratic scan where O(1)/O(log n) lookup or single-pass is required).',
            'evidence': [s for s in ('Time/TLE indicator in input', 'Nested or repeated lookup pattern') if s],
            'confidence': 0.80,
            'sufficient_evidence': True,
            'recommended_next_step': 'Check input constraints and replace repeated linear scans with hashing, sorting + two pointers, or prefix precomputation.',
            'source': 'heuristic',
        }

    # 2. Edge-case / boundary mistakes
    if any(k in combined for k in ('empty', 'single element', 'null', 'none', 'negative', 'overflow', 'zero', 'boundary', 'edge case')):
        return {
            'category': 'edge_case',
            'symptom': 'Fails on corner/boundary test cases despite passing standard examples.',
            'root_cause': 'Missing boundary guard or uninitialized base state for degenerate inputs (empty, size 1, or extreme values).',
            'evidence': ['Boundary or degenerate-input signal present in error/query'],
            'confidence': 0.78,
            'sufficient_evidence': True,
            'recommended_next_step': 'Trace your logic manually on empty input, 1-element input, and constraint extremes.',
            'source': 'heuristic',
        }

    # 3. Implementation / runtime / syntax errors
    if any(k in combined for k in ('indexerror', 'out of bounds', 'out of range', 'off-by-one', 'syntaxerror', 'typeerror', 'recursionerror', 'segmentation', 'nullpointer')):
        return {
            'category': 'implementation',
            'symptom': f"Runtime or syntax failure ({error_output[:80].strip() or 'execution error'}).",
            'root_cause': 'Incorrect loop bounds, pointer indexing, base-case guard, or language syntax in translating the approach to code.',
            'evidence': ['Explicit runtime/syntax error or off-by-one indicator'],
            'confidence': 0.85,
            'sufficient_evidence': True,
            'recommended_next_step': 'Inspect array/loop index bounds (`< len` vs `<= len`) and verify base cases before recursive or indexed access.',
            'source': 'heuristic',
        }

    # 4. Pattern recognition
    if any(k in combined for k in ('which pattern', 'how to start', 'approach', 'brute force', 'sliding window', 'two pointer', 'dp', 'greedy', 'bfs', 'dfs')):
        return {
            'category': 'pattern_recognition',
            'symptom': 'Uncertainty selecting an appropriate algorithmic paradigm for the problem.',
            'root_cause': 'Difficulty mapping problem constraints and structure to a matching algorithmic pattern.',
            'evidence': ['Approach-selection or pattern-mapping question'],
            'confidence': 0.72,
            'sufficient_evidence': True,
            'recommended_next_step': 'Identify the key constraint (contiguous subarray, monotonic order, overlapping subproblems, or graph connectivity) to narrow the pattern.',
            'source': 'heuristic',
        }

    # 5. Algorithmic logic vs conceptual depending on mode
    if mode in ('analysis', 'debug') or (code or '').strip():
        return {
            'category': 'algorithmic',
            'symptom': 'Incorrect output or stuck transition during algorithm execution.',
            'root_cause': 'Flawed state transition, loop invariant, or termination condition in the algorithm.',
            'evidence': ['Code or algorithmic failure context provided'],
            'confidence': 0.65,
            'sufficient_evidence': True,
            'recommended_next_step': 'State the loop invariant or recurrence relation explicitly and verify it holds at every step.',
            'source': 'heuristic',
        }

    return {
        'category': 'conceptual',
        'symptom': 'Conceptual gap blocking progress on the underlying topic.',
        'root_cause': 'Core data-structure or algorithmic concept needs clarification before implementation.',
        'evidence': ['Conceptual query in tutoring/coaching context'],
        'confidence': 0.65,
        'sufficient_evidence': True,
        'recommended_next_step': 'Review the core definition and trace a tiny 3-element example by hand.',
        'source': 'heuristic',
    }


def _validate_llm_diagnosis(raw_text: str) -> dict | None:
    try:
        cleaned = re.sub(r'^```[a-z]*\n?|```$', '', (raw_text or '').strip(), flags=re.MULTILINE).strip()
        data = json.loads(cleaned)
    except Exception:
        return None
    if not isinstance(data, dict):
        return None

    cat = str(data.get('category', '')).strip().lower()
    if cat not in DIAGNOSIS_CATEGORIES:
        return None
    root_cause = str(data.get('root_cause') or '').strip()
    symptom = str(data.get('symptom') or '').strip()
    next_step = str(data.get('recommended_next_step') or '').strip()
    if not root_cause or not symptom or not next_step:
        return None

    try:
        conf = max(0.0, min(1.0, float(data.get('confidence', 0.6))))
    except (TypeError, ValueError):
        conf = 0.6

    evidence = data.get('evidence')
    if not isinstance(evidence, list) or not evidence:
        evidence = [symptom]

    return {
        'category': cat,
        'symptom': symptom[:300],
        'root_cause': root_cause[:400],
        'evidence': [str(e)[:200] for e in evidence[:4]],
        'confidence': round(conf, 3),
        'sufficient_evidence': True,
        'recommended_next_step': next_step[:300],
        'source': 'llm',
    }


def _check_recurring_misconception(profile, category: str, root_cause: str) -> bool:
    terms = {category.lower(), *(w for w in root_cause.lower().split() if len(w) >= 5)}
    for entry in (profile.recurring_mistakes or []) + (profile.knowledge_gaps or []):
        name = str(entry.get('name', '')).lower()
        if name and (name in terms or any(t in name for t in terms if len(t) >= 5)):
            return True
    return False


def diagnose_learner_struggle(
    user,
    mode: str,
    *,
    message: str = '',
    code: str = '',
    error_output: str = '',
    problem=None,
    use_llm: bool = False,
    update_profile: bool = True,
) -> dict:
    """
    Diagnoses why a learner is struggling, separates root cause from symptom,
    detects recurring misconceptions from the mode-specific LearnerModeProfile,
    and updates the profile only when evidence & confidence thresholds are met.
    """
    resolved_mode = resolve_mode(mode)
    profile = get_or_create_mode_profile(user, resolved_mode)

    from .uncertainty import assess_input_uncertainty
    uncertainty = assess_input_uncertainty(
        user, resolved_mode, message=message, code=code, error_output=error_output, problem=problem
    )

    cache_digest = hashlib.sha256(
        f"{resolved_mode}:{getattr(problem, 'id', 0)}:{message.strip()}:{code.strip()}:{error_output.strip()}".encode('utf-8')
    ).hexdigest()[:24]
    cache_key = f'ai_diag_v1:{user.id}:{cache_digest}'
    cached = cache.get(cache_key)
    if isinstance(cached, dict):
        return cached

    diagnosis = _heuristic_diagnose(
        resolved_mode,
        message=message,
        code=code,
        error_output=error_output,
        problem=problem,
    )

    if use_llm and diagnosis['sufficient_evidence'] and not uncertainty['needs_clarification']:
        problem_ctx = ''
        if problem:
            problem_ctx = (
                f"Problem: {problem.title} ({problem.difficulty})\n"
                f"Constraints: {getattr(problem, 'constraints', '')[:300]}\n"
            )
        prompt = (
            f"You are MILO's Problem Diagnosis Engine in mode={resolved_mode}.\n"
            f"{MODE_DIAGNOSIS_FOCUS.get(resolved_mode, '')}\n"
            f"{problem_ctx}"
            f"Message: {message[:800]}\n"
            f"Error: {error_output[:400]}\n"
            f"Code:\n{code[:1200]}\n\n"
            "Return raw JSON only with keys: category (conceptual|pattern_recognition|algorithmic|implementation|edge_case|complexity), "
            "symptom, root_cause, evidence (list of strings), confidence (0..1), recommended_next_step."
        )
        try:
            ai_res = execute_with_fallback(
                [{'role': 'user', 'content': prompt}],
                max_tokens=450,
                temperature=0.2,
            )
            if ai_res is not None:
                validated = _validate_llm_diagnosis(ai_res.text)
                if validated is not None:
                    # Never trust LLM self-reported confidence above evidence-based confidence
                    validated['confidence'] = round(
                        min(validated['confidence'], uncertainty['evidence_confidence']), 3
                    )
                    diagnosis = validated
                else:
                    logger.warning('LLM diagnosis failed schema validation; using heuristic fallback.')
        except Exception as exc:
            logger.warning('LLM diagnosis failed (%s); using heuristic fallback.', exc)

    # Cap heuristic confidence too when conflicts or high uncertainty exist
    diagnosis['confidence'] = round(min(diagnosis['confidence'], uncertainty['evidence_confidence']), 3)
    diagnosis['epistemic_status'] = uncertainty['epistemic_status']
    diagnosis['uncertainty_level'] = uncertainty['uncertainty_level']
    diagnosis['needs_clarification'] = uncertainty['needs_clarification']
    diagnosis['clarification_questions'] = uncertainty['clarification_questions']
    diagnosis['has_conflict'] = uncertainty['has_conflict']
    diagnosis['conflicts'] = uncertainty['conflicts']

    is_recurring = _check_recurring_misconception(profile, diagnosis['category'], diagnosis['root_cause'])
    diagnosis['mode'] = resolved_mode
    diagnosis['is_recurring_misconception'] = is_recurring

    if diagnosis['category'] == 'pattern_recognition' and (problem is not None or message):
        from .patterns import check_pattern_prerequisites, identify_problem_patterns
        pat = identify_problem_patterns(problem, statement=message)
        diagnosis['identified_patterns'] = pat['patterns']
        diagnosis['missing_prerequisites'] = check_pattern_prerequisites(user, pat['prerequisites'])

    matched_entry = None
    if diagnosis['sufficient_evidence']:
        from .misconceptions import match_misconception
        topic_hint = problem.slug if problem else ''
        matched_entry = match_misconception(
            category=diagnosis['category'],
            message=message,
            code=code,
            error_output=error_output,
            topic=topic_hint,
        )
        if matched_entry is not None:
            diagnosis['matched_misconception'] = {
                'slug': matched_entry.slug,
                'title': matched_entry.title,
                'underlying_cause': matched_entry.underlying_cause,
                'corrective_approach': matched_entry.corrective_approach,
            }

    if (
        update_profile
        and uncertainty['allow_profile_update']
        and diagnosis['sufficient_evidence']
        and diagnosis['confidence'] >= MIN_EVIDENCE_CONFIDENCE_TO_UPDATE
    ):
        topic_slug = problem.slug if problem else diagnosis['category']
        evidence_type = 'verified_submission' if (error_output or '').strip() else 'ai_inferred'
        record_learner_observation(
            user,
            resolved_mode,
            evidence_type=evidence_type,
            topic_slug=topic_slug,
            gap=diagnosis['category'],
            mistake=diagnosis['root_cause'][:120],
            confidence=diagnosis['confidence'],
            idempotency_key=f'diag:{user.id}:{cache_digest}',
            metadata={'symptom': diagnosis['symptom'][:120], 'source': diagnosis['source']},
        )
        if matched_entry is not None:
            from .misconceptions import record_learner_misconception
            record_learner_misconception(
                user, resolved_mode, matched_entry, confidence=diagnosis['confidence']
            )

    cache.set(cache_key, diagnosis, timeout=DIAGNOSIS_CACHE_TTL_SECONDS)
    return diagnosis
