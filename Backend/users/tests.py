from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework.views import APIView

from core.exceptions import custom_exception_handler
from friends.models import FriendRequest, Friendship
from .models import Notification

User = get_user_model()


class BackendCoreConsistencyTests(TestCase):
    def setUp(self):
        self.u1 = User.objects.create_user(
            username='alex_dev', email='alex@example.com', password='Password123!'
        )
        self.u2 = User.objects.create_user(
            username='alice_dev', email='alice@example.com', password='Password123!'
        )
        self.u3 = User.objects.create_user(
            username='bob_dev', email='bob@example.com', password='Password123!'
        )

    def test_custom_exception_handler_masks_500_errors(self):
        factory = APIRequestFactory()
        request = factory.get('/api/boom/')
        response = custom_exception_handler(
            RuntimeError('sensitive db detail'),
            {'view': APIView(), 'request': request},
        )
        self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        self.assertNotIn('sensitive db detail', response.data['detail'])

    def test_chat_notification_deduplicates_by_sender_id_not_initials(self):
        c1 = APIClient()
        c1.force_authenticate(user=self.u1)
        res1 = c1.post(f'/api/chat/{self.u3.id}/', {'text': 'Hi from alex'}, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # u2 shares the same 'AL' initials as u1, but must still generate a notification
        c2 = APIClient()
        c2.force_authenticate(user=self.u2)
        res2 = c2.post(f'/api/chat/{self.u3.id}/', {'text': 'Hi from alice'}, format='json')
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)

        notifs = Notification.objects.filter(recipient=self.u3, notif_type='message')
        self.assertEqual(notifs.count(), 2)
        self.assertEqual({n.related_id for n in notifs}, {self.u1.id, self.u2.id})

    def test_friend_request_accept_creates_single_friendship_atomically(self):
        c1 = APIClient()
        c1.force_authenticate(user=self.u1)
        res_send = c1.post('/api/friends/send/', {'receiver_id': self.u2.id}, format='json')
        self.assertEqual(res_send.status_code, status.HTTP_201_CREATED)
        freq_id = res_send.data['id']

        c2 = APIClient()
        c2.force_authenticate(user=self.u2)
        res_acc = c2.post(f'/api/friends/requests/{freq_id}/accept/')
        self.assertEqual(res_acc.status_code, status.HTTP_200_OK)

        self.assertEqual(FriendRequest.objects.get(id=freq_id).status, 'accepted')
        self.assertEqual(Friendship.objects.count(), 1)

    def test_health_and_readiness_endpoints(self):
        client = APIClient()
        h = client.get('/api/health/')
        r = client.get('/api/ready/')
        self.assertEqual(h.status_code, status.HTTP_200_OK)
        self.assertTrue(h.json()['db_ok'])
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.assertTrue(r.json()['ready'])

    def test_readiness_returns_503_on_db_outage_and_health_degrades_on_cache_outage(self):
        from unittest.mock import patch
        client = APIClient()

        with patch('core.urls.connection.cursor', side_effect=RuntimeError('db down')):
            r = client.get('/api/ready/')
            self.assertEqual(r.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
            self.assertFalse(r.json()['ready'])
            self.assertFalse(r.json()['db_ok'])

        with patch('core.urls.cache.set', side_effect=RuntimeError('redis down')):
            h = client.get('/api/health/')
            self.assertEqual(h.status_code, status.HTTP_200_OK)
            self.assertEqual(h.json()['status'], 'degraded')
            self.assertFalse(h.json()['cache_ok'])

    def test_auth_login_profile_logout_blacklists_refresh_token(self):
        client = APIClient()
        login_res = client.post(
            '/api/auth/login/',
            {'email': 'alex@example.com', 'password': 'Password123!'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        access = login_res.data['access']
        refresh = login_res.data['refresh']

        client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        prof_res = client.get('/api/auth/profile/')
        self.assertEqual(prof_res.status_code, status.HTTP_200_OK)
        self.assertEqual(prof_res.data['email'], 'alex@example.com')

        out_res = client.post('/api/auth/logout/', {'refresh': refresh}, format='json')
        self.assertEqual(out_res.status_code, status.HTTP_200_OK)

        # Blacklisted refresh token must be rejected
        ref_res = client.post('/api/auth/token/refresh/', {'refresh': refresh}, format='json')
        self.assertEqual(ref_res.status_code, status.HTTP_401_UNAUTHORIZED)
