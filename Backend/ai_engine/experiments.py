"""
Learning Effectiveness Experimentation Engine for MILO.
Supports versioned, deterministic, mode-isolated teaching strategy experiments,
privacy-minimal outcome tracking, statistical uncertainty estimation, and
validated finding integration into the Teaching Strategy Engine.
"""
import hashlib
import math
from django.db import IntegrityError, transaction

from .learner import get_or_create_mode_profile, resolve_mode
from .models import ExperimentExposure, ExperimentOutcome, TeachingExperiment

MIN_SAMPLE_PER_ARM = 10


def assign_experiment_variant(
    experiment: TeachingExperiment,
    user,
    mode: str,
    *,
    difficulty: str = 'easy',
    weakness_category: str = '',
) -> ExperimentExposure:
    """
    Deterministically assigns (experiment, user, mode) to 'control' or 'treatment'
    using a versioned hash, preserving baseline_score and mode isolation.
    """
    resolved_mode = resolve_mode(mode)
    digest = hashlib.sha256(
        f"{experiment.slug}:{experiment.version}:{user.id}:{resolved_mode}".encode('utf-8')
    ).digest()
    variant = 'treatment' if (digest[0] % 2 == 1) else 'control'
    strategy_assigned = (
        experiment.treatment_strategy if variant == 'treatment' else experiment.control_strategy
    )
    profile = get_or_create_mode_profile(user, resolved_mode)

    with transaction.atomic():
        exposure, _ = ExperimentExposure.objects.get_or_create(
            experiment=experiment,
            user=user,
            mode=resolved_mode,
            defaults={
                'variant': variant,
                'strategy_assigned': strategy_assigned,
                'difficulty': difficulty,
                'weakness_category': weakness_category,
                'baseline_score': profile.progress_score,
            },
        )
        return exposure


def record_experiment_outcome(
    exposure: ExperimentExposure,
    *,
    passed_independently: bool,
    retention_passed: bool | None = None,
    unseen_transfer_passed: bool | None = None,
    reasoning_score: float = 0.0,
    hints_used: int = 0,
    difficulty: str = 'easy',
    idempotency_key: str | None = None,
) -> tuple[ExperimentOutcome | None, bool]:
    """Idempotently records an assessment outcome for an ExperimentExposure."""
    if idempotency_key and ExperimentOutcome.objects.filter(idempotency_key=idempotency_key).exists():
        return ExperimentOutcome.objects.filter(idempotency_key=idempotency_key).first(), False

    try:
        with transaction.atomic():
            out = ExperimentOutcome.objects.create(
                exposure=exposure,
                user=exposure.user,
                mode=exposure.mode,
                passed_independently=bool(passed_independently),
                retention_passed=retention_passed,
                unseen_transfer_passed=unseen_transfer_passed,
                reasoning_score=float(reasoning_score),
                hints_used=int(hints_used),
                difficulty=difficulty,
                idempotency_key=idempotency_key,
            )
            return out, True
    except IntegrityError:
        return ExperimentOutcome.objects.filter(idempotency_key=idempotency_key).first(), False


def _summarize_arm(outcomes: list[ExperimentOutcome]) -> dict:
    n = len(outcomes)
    if n == 0:
        return {
            'n': 0,
            'independent_pass_rate': 0.0,
            'retention_rate': None,
            'transfer_rate': None,
            'avg_reasoning_score': 0.0,
        }
    indep_rate = sum(1 for o in outcomes if o.passed_independently) / n
    ret_items = [o.retention_passed for o in outcomes if o.retention_passed is not None]
    tr_items = [o.unseen_transfer_passed for o in outcomes if o.unseen_transfer_passed is not None]
    return {
        'n': n,
        'independent_pass_rate': round(indep_rate, 3),
        'retention_rate': round(sum(1 for x in ret_items if x) / len(ret_items), 3) if ret_items else None,
        'transfer_rate': round(sum(1 for x in tr_items if x) / len(tr_items), 3) if tr_items else None,
        'avg_reasoning_score': round(sum(o.reasoning_score for o in outcomes) / n, 3),
    }


def analyze_experiment(experiment: TeachingExperiment) -> dict:
    """
    Computes control vs. treatment outcomes, lift, standard error, 95% CI,
    difficulty stratification, and explicit statistical limitations.
    """
    outcomes = list(
        ExperimentOutcome.objects
        .filter(exposure__experiment=experiment)
        .select_related('exposure')
    )
    ctrl = [o for o in outcomes if o.exposure.variant == 'control']
    trt = [o for o in outcomes if o.exposure.variant == 'treatment']

    ctrl_stats = _summarize_arm(ctrl)
    trt_stats = _summarize_arm(trt)

    n1, n2 = ctrl_stats['n'], trt_stats['n']
    p1, p2 = ctrl_stats['independent_pass_rate'], trt_stats['independent_pass_rate']
    lift = round(p2 - p1, 3)

    if n1 > 0 and n2 > 0:
        se = math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2)
        margin = round(1.96 * se, 3)
        ci_95 = [round(lift - margin, 3), round(lift + margin, 3)]
        meaningful = bool(n1 >= MIN_SAMPLE_PER_ARM and n2 >= MIN_SAMPLE_PER_ARM and abs(lift) > margin)
    else:
        se = 0.0
        margin = 0.0
        ci_95 = [0.0, 0.0]
        meaningful = False

    by_difficulty = {}
    for diff in ('easy', 'medium', 'hard'):
        d_ctrl = [o for o in ctrl if o.difficulty == diff]
        d_trt = [o for o in trt if o.difficulty == diff]
        if d_ctrl or d_trt:
            by_difficulty[diff] = {
                'control': _summarize_arm(d_ctrl),
                'treatment': _summarize_arm(d_trt),
            }

    limitations = []
    if n1 < MIN_SAMPLE_PER_ARM or n2 < MIN_SAMPLE_PER_ARM:
        limitations.append(
            f'Underpowered sample size (control n={n1}, treatment n={n2}; >= {MIN_SAMPLE_PER_ARM} per arm required).'
        )
    if not meaningful:
        limitations.append('Observed difference is not statistically distinguishable from noise (95% CI crosses zero).')
    limitations.append('Quasi-experimental / within-platform exposure; interpret lift alongside problem difficulty.')

    winning_strategy = None
    if meaningful and lift > 0:
        winning_strategy = experiment.treatment_strategy
    elif meaningful and lift < 0:
        winning_strategy = experiment.control_strategy

    return {
        'slug': experiment.slug,
        'version': experiment.version,
        'mode': experiment.mode,
        'hypothesis': experiment.hypothesis,
        'success_metric': experiment.success_metric,
        'control_strategy': experiment.control_strategy,
        'treatment_strategy': experiment.treatment_strategy,
        'control': ctrl_stats,
        'treatment': trt_stats,
        'lift': lift,
        'standard_error': round(se, 4),
        'ci_95': ci_95,
        'is_statistically_meaningful': meaningful,
        'winning_strategy': winning_strategy,
        'by_difficulty': by_difficulty,
        'limitations': limitations,
    }


def get_validated_strategy_for_weakness(mode: str, weakness_category: str = '') -> str | None:
    """
    Returns a validated winning strategy from active experiments ONLY when
    statistically meaningful and positive lift is confirmed.
    """
    resolved_mode = resolve_mode(mode)
    qs = TeachingExperiment.objects.filter(is_active=True, mode=resolved_mode)
    if weakness_category:
        qs = qs.filter(target_weakness__in=('', weakness_category))
    for exp in qs:
        report = analyze_experiment(exp)
        if report['is_statistically_meaningful'] and report['winning_strategy']:
            return report['winning_strategy']
    return None
