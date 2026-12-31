from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import PlatformProfile, VerifiedProblem

User = get_user_model()


class AnalyticsVerifySolvedTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='ana_user', email='ana@example.com', password='Password123!'
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        PlatformProfile.objects.create(
            user=self.user, platform_name='leetcode', handle='lc_tester'
        )

    @patch('challenges.views._lc_accepted_slugs', return_value={'climbing-stairs'})
    def test_verify_solved_is_idempotent(self, _mock_lc):
        payload = {
            'platform': 'leetcode',
            'slug': 'climbing-stairs',
            'difficulty': 'easy',
            'is_plan': True,
        }
        res1 = self.client.post('/api/analytics/verify-solved/', payload, format='json')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertTrue(res1.data['verified'])
        self.assertFalse(res1.data['already_credited'])
        self.assertEqual(res1.data['points_awarded'], 3)
        self.user.refresh_from_db()
        self.assertEqual(self.user.rating, 1003)

        # Second call must not re-credit
        res2 = self.client.post('/api/analytics/verify-solved/', payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertTrue(res2.data['already_credited'])
        self.assertEqual(res2.data['points_awarded'], 0)
        self.assertEqual(VerifiedProblem.objects.filter(user=self.user).count(), 1)

    def test_verify_solved_requires_slug(self):
        res = self.client.post(
            '/api/analytics/verify-solved/',
            {'platform': 'leetcode', 'slug': '   '},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class AdaptiveLearningTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='adapt_user', email='adapt@example.com', password='Password123!'
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_spaced_repetition_and_difficulty_progression(self):
        from analytics.adaptive import update_topic_mastery_on_submission
        tm = update_topic_mastery_on_submission(self.user, 'dp', 'Dynamic Programming', passed=True)
        self.assertEqual(tm.interval_days, 3)
        self.assertEqual(tm.recommended_difficulty, 'easy')

        # Consecutive passes advance interval and difficulty
        for _ in range(7):
            tm = update_topic_mastery_on_submission(self.user, 'dp', 'Dynamic Programming', passed=True)
        self.assertGreaterEqual(tm.interval_days, 7)
        self.assertEqual(tm.recommended_difficulty, 'medium')

        # Two consecutive failures drop recommended difficulty back to easy & reset interval
        update_topic_mastery_on_submission(self.user, 'dp', 'Dynamic Programming', passed=False)
        tm = update_topic_mastery_on_submission(self.user, 'dp', 'Dynamic Programming', passed=False)
        self.assertEqual(tm.interval_days, 1)
        self.assertEqual(tm.recommended_difficulty, 'easy')

    def test_recommendations_prioritize_due_revisions_and_exclude_solved(self):
        from datetime import timedelta
        from django.utils import timezone
        from analytics.models import TopicMastery
        from dsa.models import Problem, Submission, Tag

        tag = Tag.objects.create(name='Graphs')
        p_solved = Problem.objects.create(
            title='BFS Easy', slug='bfs-easy', description='BFS', difficulty='easy', is_active=True
        )
        p_solved.tags.add(tag)
        p_unsolved = Problem.objects.create(
            title='Course Schedule', slug='course-schedule', description='Topo', difficulty='easy', is_active=True
        )
        p_unsolved.tags.add(tag)
        Submission.objects.create(user=self.user, problem=p_solved, code='x', language='python', status='accepted')

        TopicMastery.objects.create(
            user=self.user,
            topic_slug='graphs',
            topic_name='Graphs',
            solved_count=1,
            failed_count=2,
            mastery_score=0.16,
            recommended_difficulty='easy',
            interval_days=1,
            next_review_at=timezone.now() - timedelta(hours=2),
        )

        res = self.client.get('/api/analytics/recommendations/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['due_revisions_count'], 1)
        rec = res.data['recommendations'][0]
        self.assertEqual(rec['category'], 'revision_due')
        self.assertEqual(rec['suggested_problem']['slug'], 'course-schedule')

    def test_milo_context_includes_focus_topics_from_topic_mastery(self):
        from analytics.models import TopicMastery
        from ai_engine.context import build_messages

        TopicMastery.objects.create(
            user=self.user,
            topic_slug='trees',
            topic_name='Trees',
            mastery_score=0.12,
            recommended_difficulty='easy',
        )
        msgs = build_messages('hint', 'Stuck on DFS', user=self.user)
        self.assertIn('Focus topics: Trees (easy)', msgs[0]['content'])


class BackgroundJobTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='job_user', email='job@example.com', password='Password123!'
        )
        self.other = User.objects.create_user(
            username='job_other', email='job_other@example.com', password='Password123!'
        )

    def test_enqueue_job_is_idempotent(self):
        from analytics.jobs import enqueue_job
        j1, c1 = enqueue_job('user_platform_sync', 'k1', user=self.user, dispatch=False)
        j2, c2 = enqueue_job('user_platform_sync', 'k1', user=self.user, dispatch=False)
        self.assertTrue(c1)
        self.assertFalse(c2)
        self.assertEqual(j1.id, j2.id)

    def test_job_retries_on_transient_failure_then_completes(self):
        from analytics.jobs import enqueue_job, execute_job
        job, _ = enqueue_job('user_platform_sync', 'k_retry', user=self.user, max_attempts=3, dispatch=False)

        calls = {'count': 0}

        def flaky_handler(_job):
            calls['count'] += 1
            if calls['count'] == 1:
                raise RuntimeError('transient timeout')
            return {'ok': True}

        job = execute_job(job.id, handlers={'user_platform_sync': flaky_handler})
        self.assertEqual(job.status, 'pending')
        self.assertEqual(job.attempts, 1)
        self.assertIn('transient timeout', job.last_error)

        job = execute_job(job.id, handlers={'user_platform_sync': flaky_handler})
        self.assertEqual(job.status, 'completed')
        self.assertEqual(job.attempts, 2)
        self.assertEqual(job.result, {'ok': True})

    def test_job_marks_failed_after_max_attempts_and_recovers_stale_lock(self):
        from datetime import timedelta
        from django.utils import timezone
        from analytics.jobs import enqueue_job, execute_job, recover_stale_jobs

        job, _ = enqueue_job('user_platform_sync', 'k_fail', user=self.user, max_attempts=1, dispatch=False)
        job = execute_job(job.id, handlers={'user_platform_sync': lambda _j: (_ for _ in ()).throw(RuntimeError('fatal'))})
        self.assertEqual(job.status, 'failed')

        # Simulate crashed worker holding an expired lock
        stale, _ = enqueue_job('user_platform_sync', 'k_stale', user=self.user, max_attempts=3, dispatch=False)
        stale.status = 'running'
        stale.attempts = 1
        stale.locked_until = timezone.now() - timedelta(minutes=5)
        stale.save(update_fields=['status', 'attempts', 'locked_until'])

        recovered = recover_stale_jobs()
        self.assertEqual(recovered, 1)
        stale.refresh_from_db()
        self.assertEqual(stale.status, 'pending')
        self.assertIsNone(stale.locked_until)

    @patch('analytics.jobs._EXECUTOR.submit')
    def test_sync_view_and_job_status_ownership(self, mock_submit):
        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post('/api/analytics/sync/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('job_id', res.data)
        mock_submit.assert_called_once()

        # Owner can inspect job
        status_res = client.get(f"/api/analytics/jobs/{res.data['job_id']}/")
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)

        # Other user cannot inspect job
        other_client = APIClient()
        other_client.force_authenticate(user=self.other)
        forbidden_res = other_client.get(f"/api/analytics/jobs/{res.data['job_id']}/")
        self.assertEqual(forbidden_res.status_code, status.HTTP_404_NOT_FOUND)
