from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils.text import slugify

from analytics.adaptive import sync_topic_mastery_from_platforms, update_topic_mastery_on_submission
from dsa.models import Submission

User = get_user_model()


class Command(BaseCommand):
    help = 'Backfills TopicMastery from historical PlatformProfile stats and dsa.Submission rows.'

    def handle(self, *args, **options):
        users_count = 0
        subs_count = 0
        for user in User.objects.all().iterator():
            sync_topic_mastery_from_platforms(user)
            users_count += 1

        qs = (
            Submission.objects
            .filter(status__in=('accepted', 'wrong', 'error'))
            .select_related('user', 'problem')
            .prefetch_related('problem__tags')
            .order_by('created_at')
        )
        for sub in qs.iterator():
            passed = sub.status == 'accepted'
            for tag in sub.problem.tags.all():
                update_topic_mastery_on_submission(
                    sub.user, slugify(tag.name), tag.name, passed=passed, now=sub.created_at
                )
            subs_count += 1

        self.stdout.write(
            self.style.SUCCESS(f'Backfilled TopicMastery for {users_count} user(s) and {subs_count} submission(s).')
        )
