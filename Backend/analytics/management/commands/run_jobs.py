from django.core.management.base import BaseCommand
from analytics.jobs import execute_job, recover_stale_jobs
from analytics.models import BackgroundJob


class Command(BaseCommand):
    help = 'Recover stale background jobs and process pending BackgroundJob records.'

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=20, help='Max pending jobs to process')

    def handle(self, *args, **options):
        recovered = recover_stale_jobs()
        if recovered:
            self.stdout.write(f'Recovered {recovered} stale job(s).')

        pending_ids = list(
            BackgroundJob.objects.filter(status='pending')
            .order_by('created_at')
            .values_list('id', flat=True)[: options['limit']]
        )
        for jid in pending_ids:
            execute_job(jid)
        self.stdout.write(self.style.SUCCESS(f'Processed {len(pending_ids)} job(s).'))
