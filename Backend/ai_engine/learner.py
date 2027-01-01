"""
Learner Understanding Engine for MILO.
Maintains five independent, mode-isolated learner profiles:
  tutor | debug | analysis | coach | mock_interview
"""
from django.db import IntegrityError, transaction
from .models import LearnerModeProfile, LearnerObservation

REQUEST_TYPE_TO_MODE = {
    'hint':           'tutor',
    'tutor':          'tutor',
    'debug':          'debug',
    'explain':        'analysis',
    'analysis':       'analysis',
    'coach':          'coach',
    'mock_interview': 'mock_interview',
}

VERIFIED_EVIDENCE_TYPES = {'verified_submission', 'verified_assessment'}

DEFAULT_CONFIDENCE = {
    'verified_submission': 0.95,
    'verified_assessment': 0.95,
    'interaction':         0.70,
    'ai_inferred':         0.40,
}


def resolve_mode(request_type: str) -> str:
    return REQUEST_TYPE_TO_MODE.get((request_type or '').strip().lower(), 'tutor')


def get_or_create_mode_profile(user, mode: str) -> LearnerModeProfile:
    resolved = resolve_mode(mode)
    profile, _ = LearnerModeProfile.objects.get_or_create(user=user, mode=resolved)
    return profile


def _upsert_named_entry(items: list, name: str, *, evidence_type: str, confidence: float, limit: int = 12) -> list:
    clean = (name or '').strip()
    if not clean:
        return items
    updated = [dict(x) for x in (items or [])]
    for entry in updated:
        if entry.get('name', '').lower() == clean.lower():
            entry['count'] = int(entry.get('count', 1)) + 1
            # Never let a lower-confidence AI assumption downgrade verified confidence
            prev_conf = float(entry.get('confidence', 0.0))
            entry['confidence'] = round(max(prev_conf, confidence), 3)
            if evidence_type in VERIFIED_EVIDENCE_TYPES:
                entry['evidence_type'] = evidence_type
            return updated[:limit]

    updated.insert(0, {
        'name': clean[:120],
        'count': 1,
        'confidence': round(confidence, 3),
        'evidence_type': evidence_type,
    })
    return updated[:limit]


def record_learner_observation(
    user,
    mode: str,
    *,
    evidence_type: str = 'interaction',
    topic_slug: str = '',
    skill: str = '',
    gap: str = '',
    mistake: str = '',
    ability: str = '',
    progress_delta: float = 0.0,
    confidence: float | None = None,
    idempotency_key: str | None = None,
    metadata: dict | None = None,
) -> tuple[LearnerModeProfile, bool]:
    """
    Atomically appends an immutable LearnerObservation and updates the user's
    mode-specific LearnerModeProfile. Returns (profile, created).
    Duplicate idempotency_key calls are safely ignored without modifying state.
    """
    if user is None or not getattr(user, 'pk', None):
        raise ValueError('Authenticated user is required to record learner observation.')

    resolved_mode = resolve_mode(mode)
    if evidence_type not in DEFAULT_CONFIDENCE:
        raise ValueError(f'Invalid evidence_type: {evidence_type}')

    obs_conf = float(
        DEFAULT_CONFIDENCE[evidence_type] if confidence is None else max(0.0, min(1.0, confidence))
    )
    is_verified = evidence_type in VERIFIED_EVIDENCE_TYPES
    signal_kind = (
        'gap' if gap else
        'mistake' if mistake else
        'ability' if ability else
        'skill' if skill else
        'interaction'
    )
    signal_label = gap or mistake or ability or skill or topic_slug or resolved_mode

    with transaction.atomic():
        profile, _ = LearnerModeProfile.objects.select_for_update().get_or_create(
            user=user,
            mode=resolved_mode,
        )

        if idempotency_key and LearnerObservation.objects.filter(idempotency_key=idempotency_key).exists():
            return profile, False

        try:
            with transaction.atomic():
                LearnerObservation.objects.create(
                    profile=profile,
                    user=user,
                    mode=resolved_mode,
                    evidence_type=evidence_type,
                    idempotency_key=idempotency_key,
                    topic_slug=(topic_slug or '')[:100],
                    signal_kind=signal_kind,
                    signal_label=str(signal_label)[:150],
                    confidence=obs_conf,
                    progress_delta=float(progress_delta),
                    metadata=metadata or {},
                )
        except IntegrityError:
            return profile, False

        # Update mode-specific aggregations
        if topic_slug or skill:
            key = (topic_slug or skill).strip().lower()
            skills = dict(profile.skills or {})
            entry = dict(skills.get(key, {'score': 0.0, 'verified_count': 0, 'inferred_count': 0}))
            if is_verified:
                entry['verified_count'] = int(entry.get('verified_count', 0)) + 1
                entry['score'] = round(min(1.0, max(0.0, float(entry.get('score', 0.0)) + max(0.05, progress_delta))), 3)
            else:
                entry['inferred_count'] = int(entry.get('inferred_count', 0)) + 1
                if progress_delta > 0:
                    entry['score'] = round(min(1.0, float(entry.get('score', 0.0)) + progress_delta * 0.5), 3)
            skills[key] = entry
            profile.skills = skills

        if gap:
            profile.knowledge_gaps = _upsert_named_entry(
                profile.knowledge_gaps, gap, evidence_type=evidence_type, confidence=obs_conf
            )
        if mistake:
            profile.recurring_mistakes = _upsert_named_entry(
                profile.recurring_mistakes, mistake, evidence_type=evidence_type, confidence=obs_conf
            )
        if ability:
            profile.demonstrated_abilities = _upsert_named_entry(
                profile.demonstrated_abilities, ability, evidence_type=evidence_type, confidence=obs_conf
            )

        if is_verified:
            profile.verified_obs_count += 1
            profile.progress_score = round(min(1.0, max(0.0, profile.progress_score + progress_delta)), 3)
        elif evidence_type == 'ai_inferred':
            profile.inferred_obs_count += 1
        else:
            profile.interaction_count += 1
            if progress_delta > 0:
                profile.progress_score = round(min(1.0, profile.progress_score + progress_delta * 0.25), 3)

        total_weight = (profile.verified_obs_count * 1.0) + (profile.interaction_count * 0.6) + (profile.inferred_obs_count * 0.3)
        total_obs = profile.verified_obs_count + profile.interaction_count + profile.inferred_obs_count
        profile.confidence = round(min(1.0, total_weight / max(1, total_obs)), 3)
        profile.save()

    return profile, True


def get_mode_context_summary(user, request_type: str) -> str:
    """
    Returns a compact, mode-isolated learner summary for prompt context assembly
    and future diagnosis / teaching-strategy / evaluation components.
    """
    if user is None or not getattr(user, 'pk', None):
        return ''

    mode = resolve_mode(request_type)
    profile = LearnerModeProfile.objects.filter(user=user, mode=mode).first()
    if not profile:
        return ''

    parts = [f"Mode={mode} progress={int(profile.progress_score * 100)}% (conf={profile.confidence:.2f})"]
    if profile.knowledge_gaps:
        gaps = ', '.join(g['name'] for g in profile.knowledge_gaps[:2] if g.get('name'))
        if gaps:
            parts.append(f"Gaps: {gaps}")
    if profile.recurring_mistakes:
        mistakes = ', '.join(m['name'] for m in profile.recurring_mistakes[:2] if m.get('name'))
        if mistakes:
            parts.append(f"Mistakes: {mistakes}")
    if profile.demonstrated_abilities:
        abilities = ', '.join(a['name'] for a in profile.demonstrated_abilities[:2] if a.get('name'))
        if abilities:
            parts.append(f"Abilities: {abilities}")
    return '; '.join(parts)
