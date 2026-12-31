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
