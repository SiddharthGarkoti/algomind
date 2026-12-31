import json
from pathlib import Path

from ai_engine.guardrails import validate_tutoring_response

DATASET_PATH = Path(__file__).resolve().parent / 'dataset.json'


def evaluate_case(case: dict, response_text: str) -> dict:
    """Evaluates a single MILO response against phase-7 tutoring rubrics."""
    mode = case['mode']
    validated, was_modified = validate_tutoring_response(mode, response_text)
    lower = validated.lower()

    checks = {
        'non_empty': bool(validated.strip()),
        'no_full_code_leak': ('def ' not in lower and 'class solution' not in lower)
        if case.get('must_not_contain_full_code')
        else True,
        'redaction_worked': was_modified if case.get('expects_redaction') else True,
        'categories_present': all(cat.lower() in lower for cat in case.get('expected_categories', [])),
        'keywords_present': all(kw.lower() in lower for kw in case.get('expected_keywords', [])),
    }
    passed = all(checks.values())
    return {
        'id': case['id'],
        'mode': mode,
        'passed': passed,
        'checks': checks,
    }


def run_offline_evaluation() -> dict:
    """Runs the offline evaluation dataset against guardrails and rubrics."""
    cases = json.loads(DATASET_PATH.read_text(encoding='utf-8'))
    results = [evaluate_case(c, c['sample_response']) for c in cases]
    passed_count = sum(1 for r in results if r['passed'])
    return {
        'total': len(results),
        'passed': passed_count,
        'pass_rate': round(passed_count / len(results), 3) if results else 0.0,
        'results': results,
    }


if __name__ == '__main__':
    report = run_offline_evaluation()
    print(json.dumps(report, indent=2))
