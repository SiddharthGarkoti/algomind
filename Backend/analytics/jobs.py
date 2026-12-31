import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from django.db import close_old_connections, transaction
from django.utils import timezone

from .models import BackgroundJob

logger = logging.getLogger('analytics')

# Bounded executor prevents unbounded daemon thread spawning under load
_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix='algomind-job')
JOB_LOCK_TIMEOUT_SECONDS = 120


def _run_user_platform_sync(job: BackgroundJob) -> dict:
    from .views import _sync_user_platforms_background
    if not job.user_id:
        return {'synced': False, 'reason': 'No user_id'}
    _sync_user_platforms_background(job.user_id)
    return {'synced': True, 'user_id': job.user_id}


def _run_daily_inactive_sync(job: BackgroundJob) -> dict:
    from .sync_tasks import sync_inactive_users_daily
    force = bool((job.payload or {}).get('force', False))
    return sync_inactive_users_daily(force=force)


JOB_HANDLERS = {
    'user_platform_sync': _run_user_platform_sync,
    'daily_inactive_sync': _run_daily_inactive_sync,
}


def enqueue_job(
    job_type: str,
    idempotency_key: str,
    *,
    user=None,
    payload: dict | None = None,
    max_attempts: int = 3,
    dispatch: bool = True,
) -> tuple[BackgroundJob, bool]:
    """
    Idempotently creates or retrieves a BackgroundJob by idempotency_key.
    If dispatch=True and the job is newly created, submits it to the bounded executor.
    """
    with transaction.atomic():
        job, created = BackgroundJob.objects.get_or_create(
            idempotency_key=idempotency_key,
            defaults={
                'job_type': job_type,
                'user': user,
                'payload': payload or {},
                'max_attempts': max_attempts,
                'status': 'pending',
            },
        )
    if created and dispatch:
        _EXECUTOR.submit(_execute_job_safe, job.id)
    return job, created


def _execute_job_safe(job_id: int) -> None:
    try:
        close_old_connections()
        execute_job(job_id)
    except Exception as exc:
        logger.exception('Unexpected error in background job %s: %s', job_id, exc)
    finally:
        close_old_connections()


def execute_job(job_id: int, handlers: dict | None = None, now=None) -> BackgroundJob | None:
    """
    Claims a pending (or stale-locked) job atomically, executes its handler,
    and transitions it to completed, pending (retry), or failed.
    """
    now = now or timezone.now()
    registry = handlers if handlers is not None else JOB_HANDLERS

    with transaction.atomic():
        job = BackgroundJob.objects.select_for_update().filter(id=job_id).first()
        if not job:
            return None
        is_stale_running = (
            job.status == 'running' and job.locked_until is not None and job.locked_until <= now
        )
        if job.status not in ('pending',) and not is_stale_running:
            return job

        job.status = 'running'
        job.attempts += 1
        job.started_at = job.started_at or now
        job.locked_until = now + timedelta(seconds=JOB_LOCK_TIMEOUT_SECONDS)
        job.save(update_fields=['status', 'attempts', 'started_at', 'locked_until'])

    handler = registry.get(job.job_type)
    if handler is None:
        job.status = 'failed'
        job.last_error = f'Unknown job_type: {job.job_type}'
        job.locked_until = None
        job.completed_at = timezone.now()
        job.save(update_fields=['status', 'last_error', 'locked_until', 'completed_at'])
        return job

    try:
        result = handler(job) or {}
        job.status = 'completed'
        job.result = result
        job.last_error = ''
        job.locked_until = None
        job.completed_at = timezone.now()
        job.save(update_fields=['status', 'result', 'last_error', 'locked_until', 'completed_at'])
        logger.info('BackgroundJob %s (%s) completed on attempt %s', job.id, job.job_type, job.attempts)
    except Exception as exc:
        job.last_error = str(exc)[:1000]
        job.locked_until = None
        if job.attempts < job.max_attempts:
            job.status = 'pending'
            logger.warning(
                'BackgroundJob %s (%s) failed attempt %s/%s (%s); scheduled retry.',
                job.id, job.job_type, job.attempts, job.max_attempts, exc,
            )
            job.save(update_fields=['status', 'last_error', 'locked_until'])
        else:
            job.status = 'failed'
            job.completed_at = timezone.now()
            logger.error(
                'BackgroundJob %s (%s) permanently failed after %s attempts: %s',
                job.id, job.job_type, job.attempts, exc,
            )
            job.save(update_fields=['status', 'last_error', 'locked_until', 'completed_at'])
    return job


def recover_stale_jobs(now=None) -> int:
    """Resets crashed/timed-out running jobs back to pending (or failed if exhausted)."""
    now = now or timezone.now()
    recovered = 0
    with transaction.atomic():
        stale = list(
            BackgroundJob.objects.select_for_update().filter(
                status='running', locked_until__lte=now
            )
        )
        for job in stale:
            job.locked_until = None
            if job.attempts < job.max_attempts:
                job.status = 'pending'
                job.last_error = 'Recovered from stale worker lock.'
                job.save(update_fields=['status', 'locked_until', 'last_error'])
            else:
                job.status = 'failed'
                job.last_error = 'Worker lock expired after max attempts.'
                job.completed_at = now
                job.save(update_fields=['status', 'locked_until', 'last_error', 'completed_at'])
            recovered += 1
    return recovered
