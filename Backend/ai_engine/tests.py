from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from dsa.models import Problem
from .context import build_messages
from .models import AIRequest
from .providers import AIResult, BaseAIProvider, execute_with_fallback
from .services import generate_plan

User = get_user_model()


class _FakeProvider(BaseAIProvider):
    def __init__(self, name, configured=True, fail=False, text='ok'):
        self.name = name
        self._configured = configured
        self._fail = fail
        self._text = text

    def is_configured(self):
        return self._configured

    def generate(self, messages, **kwargs):
        if self._fail:
            raise RuntimeError(f'{self.name} down')
        return AIResult(
            text=self._text,
            provider=self.name,
            model=f'{self.name}-model',
            prompt_tokens=10,
            completion_tokens=20,
            latency_ms=42,
        )


class AIEngineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='ai_user', email='ai@example.com', password='Password123!'
        )
        self.other = User.objects.create_user(
            username='other_ai', email='other_ai@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Valid Anagram',
            slug='valid-anagram',
            description='Check if two strings are anagrams.',
            difficulty='easy',
            is_active=True,
        )

    def test_provider_fallback_and_exhaustion(self):
        p1 = _FakeProvider('gemini', configured=True, fail=True)
        p2 = _FakeProvider('groq', configured=True, fail=False, text='hint from groq')
        res = execute_with_fallback(
            [{'role': 'user', 'content': 'help'}],
            providers=(p1, p2),
        )
        self.assertEqual(res.provider, 'groq')
        self.assertEqual(res.status, 'fallback')
        self.assertEqual(res.text, 'hint from groq')

        with self.assertRaises(RuntimeError):
            execute_with_fallback(
                [{'role': 'user', 'content': 'help'}],
                providers=(p1,),
            )

    def test_build_messages_isolates_user_history_and_bounds_context(self):
        AIRequest.objects.create(
            user=self.other, problem=self.problem, request_type='hint',
            user_input='other secret', ai_response='other answer',
        )
        AIRequest.objects.create(
            user=self.user, problem=self.problem, request_type='hint',
            user_input='my first question', ai_response='my first hint',
        )
        msgs = build_messages(
            'hint', 'my second question', problem=self.problem, user=self.user, max_history_turns=4
        )
        contents = ' '.join(m['content'] for m in msgs)
        self.assertIn('my first question', contents)
        self.assertIn('my first hint', contents)
        self.assertNotIn('other secret', contents)

    @patch('ai_engine.services.call_ai', return_value='not-valid-json')
    def test_generate_plan_falls_back_on_invalid_json(self, _mock_ai):
        plan = generate_plan(
            [{'topic_name': 'Graphs', 'problems_solved': 1}],
            'Balanced',
            {'total_solved': 5, 'easy_solved': 5, 'medium_solved': 0, 'hard_solved': 0, 'rating': 1015},
        )
        self.assertEqual(plan['daily_goal'], 3)
        self.assertEqual(plan['topics'][0]['name'], 'Graphs')

    @patch('ai_engine.views.call_ai_structured')
    def test_hint_view_persists_telemetry_and_explain_caches(self, mock_ai):
        mock_ai.return_value = AIResult(
            text='Try a frequency map.',
            provider='groq',
            model='llama-3.1-8b-instant',
            prompt_tokens=100,
            completion_tokens=25,
            latency_ms=150,
            status='success',
        )
        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post(
            '/api/ai/hint/',
            {'problem_id': self.problem.id, 'message': 'How do I start?'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['response'], 'Try a frequency map.')

        req = AIRequest.objects.get(user=self.user)
        self.assertEqual(req.provider, 'groq')
        self.assertEqual(req.model_name, 'llama-3.1-8b-instant')
        self.assertEqual(req.prompt_tokens, 100)
        self.assertEqual(req.completion_tokens, 25)
        self.assertEqual(req.latency_ms, 150)
        self.assertEqual(req.status, 'success')
