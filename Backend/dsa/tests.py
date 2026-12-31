from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import Problem, Submission

User = get_user_model()


class DSASubmitTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='dsa_user', email='dsa@example.com', password='Password123!'
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.problem = Problem.objects.create(
            title='Two Sum',
            slug='two-sum',
            description='Find two numbers.',
            difficulty='medium',
            is_active=True,
        )

    def test_submit_accepted_awards_rating_once(self):
        payload = {
            'problem': self.problem.id,
            'code': 'print(1)',
            'language': 'python',
            'status': 'accepted',
        }
        res1 = self.client.post('/api/dsa/submit/', payload, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        self.user.refresh_from_db()
        self.assertEqual(self.user.rating, 1004)  # +4 for medium

        # Resubmission should not award duplicate rating
        res2 = self.client.post('/api/dsa/submit/', payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.user.refresh_from_db()
        self.assertEqual(self.user.rating, 1004)
        self.assertEqual(Submission.objects.filter(user=self.user, problem=self.problem).count(), 2)

    def test_submit_inactive_problem_rejected(self):
        inactive = Problem.objects.create(
            title='Archived',
            slug='archived',
            description='Old',
            difficulty='easy',
            is_active=False,
        )
        res = self.client.post(
            '/api/dsa/submit/',
            {'problem': inactive.id, 'code': 'x', 'language': 'python', 'status': 'accepted'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_tag_list_caches_repeated_reads(self):
        from django.core.cache import cache
        from .models import Tag
        cache.clear()
        Tag.objects.create(name='arrays')
        Tag.objects.create(name='dp')

        res1 = self.client.get('/api/dsa/tags/')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)

        # Second request served from cache with 0 DB queries
        with self.assertNumQueries(0):
            res2 = self.client.get('/api/dsa/tags/')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data, res2.data)

    def test_end_to_end_submit_updates_mastery_and_recommendations(self):
        from .models import Tag
        tag = Tag.objects.create(name='Arrays')
        self.problem.tags.add(tag)
        p2 = Problem.objects.create(
            title='Best Time to Buy Stock',
            slug='best-time-stock',
            description='Maximize profit.',
            difficulty='easy',
            is_active=True,
        )
        p2.tags.add(tag)

        # Submit wrong answer first -> sets easy difficulty & failed_count=1
        r_fail = self.client.post(
            '/api/dsa/submit/',
            {'problem': self.problem.id, 'code': 'pass', 'language': 'python', 'status': 'wrong'},
            format='json',
        )
        self.assertEqual(r_fail.status_code, status.HTTP_201_CREATED)

        # Submit accepted -> updates mastery & rating
        r_pass = self.client.post(
            '/api/dsa/submit/',
            {'problem': self.problem.id, 'code': 'return 1', 'language': 'python', 'status': 'accepted'},
            format='json',
        )
        self.assertEqual(r_pass.status_code, status.HTTP_201_CREATED)

        rec_res = self.client.get('/api/analytics/recommendations/')
        self.assertEqual(rec_res.status_code, status.HTTP_200_OK)
        self.assertEqual(rec_res.data['total_tracked_topics'], 1)
        self.assertEqual(rec_res.data['recommendations'][0]['suggested_problem']['slug'], 'best-time-stock')

    def test_execute_code_uses_isolated_sandbox_never_local_subprocess(self):
        from unittest.mock import MagicMock, patch
        import base64

        b64_out = base64.b64encode(b'42\n').decode('ascii')
        post_resp = MagicMock()
        post_resp.json.return_value = {'token': 'tok-123'}
        get_resp = MagicMock()
        get_resp.json.return_value = {
            'status': {'id': 3, 'description': 'Accepted'},
            'stdout': b64_out,
            'time': '0.012',
            'memory': 4096,
        }

        with patch('subprocess.run', side_effect=AssertionError('Local subprocess must never run!')), \
             patch('subprocess.Popen', side_effect=AssertionError('Local Popen must never run!')), \
             patch('dsa.sandbox.requests.post', return_value=post_resp) as mock_post, \
             patch('dsa.sandbox.requests.get', return_value=get_resp):
            res = self.client.post(
                '/api/dsa/execute-code/',
                {'code': 'print(42)', 'language': 'python', 'stdin': ''},
                format='json',
            )
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data['status'], '0')
            self.assertEqual(res.data['program_output'], '42\n')
            sent_payload = mock_post.call_args.kwargs['json']
            self.assertLessEqual(sent_payload['cpu_time_limit'], 5.0)
            self.assertLessEqual(sent_payload['memory_limit'], 262144)

        # Sandbox outage must fail closed (sandbox_unavailable), never fall back to local subprocess
        with patch('subprocess.run', side_effect=AssertionError('Local subprocess must never run!')), \
             patch('dsa.sandbox.requests.post', side_effect=RuntimeError('judge0 down')):
            res_down = self.client.post(
                '/api/dsa/execute-code/',
                {'code': 'print(1)', 'language': 'python'},
                format='json',
            )
            self.assertEqual(res_down.status_code, status.HTTP_200_OK)
            self.assertEqual(res_down.data['failure_category'], 'sandbox_unavailable')
