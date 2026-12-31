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
