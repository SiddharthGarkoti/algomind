"""
Code Execution & Verification Intelligence for MILO.
Runs learner code in the isolated Judge0 sandbox against official, custom,
and constraint-generated edge cases, redacts hidden test outputs, classifies
failures, verifies proposed fixes, and logs verified evidence into MILO's
Debug and Tutor learner profiles.
"""
from dsa.sandbox import execute_in_sandbox
from .learner import record_learner_observation, resolve_mode


def generate_edge_cases(problem=None, constraints_text: str = '') -> list[dict]:
    """
    Generates boundary test inputs from problem constraints.
    Marked is_generated=True (never treated as proof of correctness).
    """
    cons = (
        f"{getattr(problem, 'constraints', '') or ''}\n{constraints_text or ''}"
    ).lower()

    cases = [
        {'stdin': '', 'expected_output': None, 'label': 'empty_input', 'is_generated': True, 'hidden': False},
        {'stdin': '0\n', 'expected_output': None, 'label': 'zero_boundary', 'is_generated': True, 'hidden': False},
        {'stdin': '1\n1\n', 'expected_output': None, 'label': 'single_element', 'is_generated': True, 'hidden': False},
    ]
    if 'negative' in cons or '-10' in cons:
        cases.append({
            'stdin': '2\n-1 -5\n',
            'expected_output': None,
            'label': 'negative_values',
            'is_generated': True,
            'hidden': False,
        })
    return cases


def verify_code_against_cases(
    *,
    code: str,
    language: str,
    test_cases: list[dict],
    problem=None,
    include_generated_edge_cases: bool = False,
    user=None,
    mode: str = 'debug',
) -> dict:
    """
    Executes code in the isolated sandbox across provided test cases (and optional
    generated edge cases), classifies failures, and redacts hidden case outputs.
    """
    all_cases = list(test_cases or [])
    if include_generated_edge_cases:
        all_cases.extend(generate_edge_cases(problem))

    results = []
    passed_official = 0
    total_official = 0
    overall_category = 'passed'

    for idx, tc in enumerate(all_cases):
        is_generated = bool(tc.get('is_generated', False))
        is_hidden = bool(tc.get('hidden', False))
        stdin = str(tc.get('stdin', '') or '')
        expected = tc.get('expected_output')

        exec_res = execute_in_sandbox(language=language, code=code, stdin=stdin)
        cat = exec_res.get('failure_category', 'runtime_error')
        actual = (exec_res.get('program_output') or '').strip()

        if cat == 'passed' and expected is not None:
            if actual != str(expected).strip():
                cat = 'wrong_answer'

        case_passed = cat == 'passed'
        if not is_generated:
            total_official += 1
            if case_passed:
                passed_official += 1
        if not case_passed and overall_category == 'passed':
            overall_category = cat

        results.append({
            'index': idx,
            'label': tc.get('label') or f'case_{idx + 1}',
            'is_generated': is_generated,
            'hidden': is_hidden,
            'passed': case_passed,
            'failure_category': cat,
            'expected_output': '[hidden]' if is_hidden else expected,
            'actual_output': '[hidden]' if is_hidden else (actual if case_passed or cat == 'wrong_answer' else ''),
            'error': exec_res.get('compiler_error', '') if not case_passed else '',
            'time': exec_res.get('time'),
            'memory': exec_res.get('memory'),
        })

    all_official_passed = total_official > 0 and passed_official == total_official
    proof_of_correctness = bool(all_official_passed)  # Generated cases alone never prove correctness

    if user is not None and getattr(user, 'pk', None) and mode in ('debug', 'tutor', 'hint'):
        resolved = resolve_mode(mode)
        topic = problem.slug if problem else language
        if all_official_passed:
            record_learner_observation(
                user,
                resolved,
                evidence_type='verified_assessment',
                topic_slug=topic,
                ability=f'Verified code execution ({language})',
                progress_delta=0.10,
            )
        elif overall_category != 'passed' and overall_category != 'sandbox_unavailable':
            record_learner_observation(
                user,
                resolved,
                evidence_type='verified_assessment',
                topic_slug=topic,
                gap=overall_category,
                mistake=f'Execution {overall_category} ({language})',
                progress_delta=0.0,
            )

    return {
        'overall_passed': all_official_passed if total_official > 0 else overall_category == 'passed',
        'proof_of_correctness': proof_of_correctness,
        'failure_category': overall_category,
        'passed_official': passed_official,
        'total_official': total_official,
        'results': results,
    }
