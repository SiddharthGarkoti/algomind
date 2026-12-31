from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import Party, PartyMember, PartyStrikeLog

User = get_user_model()


class VersusChallengesTests(TestCase):
    def setUp(self):
        self.host = User.objects.create_user(
            username='host_user', email='host@example.com', password='Password123!'
        )
        self.opponent = User.objects.create_user(
            username='opp_user', email='opp@example.com', password='Password123!'
        )
        self.third = User.objects.create_user(
            username='third_user', email='third@example.com', password='Password123!'
        )
        self.party = Party.objects.create(
            host=self.host,
            name='1v1 Test',
            match_type='versus',
            versus_mode='competitive',
            versus_q_data={'slug': 'two-sum', 'diff': 'medium'},
            duration_minutes=30,
        )
        PartyMember.objects.create(party=self.party, user=self.host)

    def test_versus_join_enforces_two_player_limit(self):
        client = APIClient()
        client.force_authenticate(user=self.opponent)
        res1 = client.post(f'/api/challenges/party/{self.party.code}/join/')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        client.force_authenticate(user=self.third)
        res2 = client.post(f'/api/challenges/party/{self.party.code}/join/')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_versus_submit_assigns_exclusive_rank_1_and_finishes(self):
        PartyMember.objects.create(party=self.party, user=self.opponent)
        self.party.status = 'active'
        self.party.save(update_fields=['status'])

        c_host = APIClient()
        c_host.force_authenticate(user=self.host)
        res_h = c_host.post(
            f'/api/challenges/party/{self.party.code}/versus-submit/',
            {'passed': True},
            format='json',
        )
        self.assertEqual(res_h.status_code, status.HTTP_200_OK)

        c_opp = APIClient()
        c_opp.force_authenticate(user=self.opponent)
        res_o = c_opp.post(
            f'/api/challenges/party/{self.party.code}/versus-submit/',
            {'passed': True},
            format='json',
        )
        self.assertEqual(res_o.status_code, status.HTTP_200_OK)

        self.party.refresh_from_db()
        self.host.refresh_from_db()
        self.opponent.refresh_from_db()
        m_host = self.party.members.get(user=self.host)
        m_opp = self.party.members.get(user=self.opponent)

        self.assertEqual(m_host.rank, 1)
        self.assertEqual(m_opp.rank, 2)
        self.assertEqual(self.party.status, 'finished')
        self.assertEqual(self.host.rating, 1004)  # +4 for medium competitive win
        self.assertEqual(self.opponent.rating, 1000)

    def test_versus_hint_foul_validates_penalty_and_active_status(self):
        PartyMember.objects.create(party=self.party, user=self.opponent)
        client = APIClient()
        client.force_authenticate(user=self.host)

        # Inactive party rejected
        res_inactive = client.post(
            f'/api/challenges/party/{self.party.code}/versus-hint/',
            {'hint_index': 0, 'penalty_seconds': 180},
            format='json',
        )
        self.assertEqual(res_inactive.status_code, status.HTTP_400_BAD_REQUEST)

        self.party.status = 'active'
        self.party.save(update_fields=['status'])

        # Negative penalty rejected
        res_neg = client.post(
            f'/api/challenges/party/{self.party.code}/versus-hint/',
            {'hint_index': 0, 'penalty_seconds': -60},
            format='json',
        )
        self.assertEqual(res_neg.status_code, status.HTTP_400_BAD_REQUEST)

        res_ok = client.post(
            f'/api/challenges/party/{self.party.code}/versus-hint/',
            {'hint_index': 1, 'penalty_seconds': 120},
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(PartyStrikeLog.objects.filter(party=self.party).count(), 1)

    def test_versus_giveup_finishes_match_and_awards_opponent_rank_1(self):
        PartyMember.objects.create(party=self.party, user=self.opponent)
        self.party.status = 'active'
        self.party.save(update_fields=['status'])

        client = APIClient()
        client.force_authenticate(user=self.host)
        res = client.post(f'/api/challenges/party/{self.party.code}/versus-giveup/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.party.refresh_from_db()
        self.assertEqual(self.party.status, 'finished')
        self.assertEqual(self.party.members.get(user=self.host).rank, 2)
        self.assertEqual(self.party.members.get(user=self.opponent).rank, 1)

    def test_report_active_question(self):
        client = APIClient()
        client.force_authenticate(user=self.host)
        res = client.post(
            f'/api/challenges/party/{self.party.code}/active-question/',
            {'slug': 'two-sum', 'title': 'Two Sum'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {'status': 'ok'})

    def test_party_detail_avoids_n_plus_one_queries(self):
        from .models import PartyQuestion, QuestionCompletion
        q1 = PartyQuestion.objects.create(
            party=self.party, title='Q1', platform='leetcode',
            url='https://leetcode.com/problems/q1/', slug='q1', difficulty='easy', order=0
        )
        q2 = PartyQuestion.objects.create(
            party=self.party, title='Q2', platform='leetcode',
            url='https://leetcode.com/problems/q2/', slug='q2', difficulty='medium', order=1
        )
        m2 = PartyMember.objects.create(party=self.party, user=self.opponent)
        m3 = PartyMember.objects.create(party=self.party, user=self.third)
        QuestionCompletion.objects.create(member=m2, question=q1, verified=True)
        QuestionCompletion.objects.create(member=m3, question=q2, verified=True)

        client = APIClient()
        client.force_authenticate(user=self.host)
        # Constant 8 queries (1 party + 7 prefetches) regardless of member/question count
        with self.assertNumQueries(8):
            res = client.get(f'/api/challenges/party/{self.party.code}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['member_count'], 3)
