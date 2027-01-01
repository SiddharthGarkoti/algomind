from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from dsa.models import Problem
from .context import build_messages
from .guardrails import validate_tutoring_response
from .models import AIRequest
from .prompts import PROMPT_VERSION, get_system_prompt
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

    def test_prompt_v2_includes_constraints_examples_and_learner_context(self):
        self.assertEqual(PROMPT_VERSION, 'v2')
        self.problem.constraints = '1 <= s.length <= 10^5'
        self.problem.examples = 's = "anagram", t = "nagaram" -> true'
        prompt = get_system_prompt('debug', problem=self.problem, learner_summary='Rating 1200, Level 2')
        self.assertIn('1 <= s.length <= 10^5', prompt)
        self.assertIn('anagram', prompt)
        self.assertIn('Rating 1200, Level 2', prompt)
        self.assertIn('Syntax Error', prompt)

    def test_tutoring_guardrail_redacts_full_code_in_hint_mode(self):
        leaked = 'Try this:\n```python\ndef solve(nums):\n    return sum(nums)\n```'
        cleaned, modified = validate_tutoring_response('hint', leaked)
        self.assertTrue(modified)
        self.assertNotIn('def solve', cleaned)

        # Explain mode may include illustrative code without redaction
        _kept, explain_mod = validate_tutoring_response('explain', leaked)
        self.assertFalse(explain_mod)

    def test_build_messages_includes_optional_student_code_and_error(self):
        msgs = build_messages(
            'debug',
            'Why does this fail?',
            problem=self.problem,
            user=self.user,
            code='print(nums[len(nums)])',
            language='python',
            error_output='IndexError: list index out of range',
        )
        last_msg = msgs[-1]['content']
        self.assertIn('print(nums[len(nums)])', last_msg)
        self.assertIn('IndexError', last_msg)

    @patch('ai_engine.views.call_ai_structured', side_effect=RuntimeError('provider timeout'))
    def test_hint_view_returns_503_and_records_error_status_on_provider_failure(self, _mock_fail):
        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post(
            '/api/ai/hint/',
            {'problem_id': self.problem.id, 'message': 'Help'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        err_req = AIRequest.objects.filter(user=self.user, status='error').first()
        self.assertIsNotNone(err_req)


class LearnerUnderstandingEngineTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='lue_user', email='lue@example.com', password='Password123!'
        )
        self.other = User.objects.create_user(
            username='lue_other', email='lue_other@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Valid Parentheses',
            slug='valid-parentheses',
            description='Check balanced brackets.',
            difficulty='easy',
            is_active=True,
        )

    def test_five_profiles_are_independent_and_mode_isolated_in_context(self):
        from .learner import record_learner_observation
        from .models import LearnerModeProfile

        record_learner_observation(
            self.user, 'debug', evidence_type='verified_submission',
            mistake='IndexError off-by-one', gap='stack', idempotency_key='m1'
        )
        record_learner_observation(
            self.user, 'tutor', evidence_type='interaction',
            ability='Identified stack invariant', progress_delta=0.2, idempotency_key='m2'
        )
        record_learner_observation(
            self.user, 'analysis', evidence_type='verified_assessment',
            skill='time-complexity', progress_delta=0.3, idempotency_key='m3'
        )
        record_learner_observation(
            self.user, 'coach', evidence_type='interaction',
            gap='consistency', idempotency_key='m4'
        )
        record_learner_observation(
            self.user, 'mock_interview', evidence_type='ai_inferred',
            mistake='skipped edge cases', idempotency_key='m5'
        )

        self.assertEqual(LearnerModeProfile.objects.filter(user=self.user).count(), 5)

        debug_msgs = build_messages('debug', 'Why?', user=self.user)
        tutor_msgs = build_messages('hint', 'Next step?', user=self.user)
        analysis_msgs = build_messages('explain', 'Big-O?', user=self.user)

        self.assertIn('IndexError off-by-one', debug_msgs[0]['content'])
        self.assertNotIn('IndexError off-by-one', tutor_msgs[0]['content'])
        self.assertIn('Identified stack invariant', tutor_msgs[0]['content'])
        self.assertNotIn('Identified stack invariant', analysis_msgs[0]['content'])

    def test_verified_vs_inferred_confidence_and_idempotency_and_history(self):
        from .learner import record_learner_observation
        from .models import LearnerObservation

        p1, c1 = record_learner_observation(
            self.user, 'tutor', evidence_type='verified_submission',
            topic_slug='stack', gap='empty-stack', progress_delta=0.2, idempotency_key='dup-key'
        )
        self.assertTrue(c1)
        self.assertEqual(p1.verified_obs_count, 1)
        self.assertEqual(p1.inferred_obs_count, 0)
        self.assertGreater(p1.confidence, 0.9)

        # Duplicate idempotency_key must not double-count
        p2, c2 = record_learner_observation(
            self.user, 'tutor', evidence_type='verified_submission',
            topic_slug='stack', gap='empty-stack', progress_delta=0.2, idempotency_key='dup-key'
        )
        self.assertFalse(c2)
        self.assertEqual(p2.verified_obs_count, 1)

        # AI-inferred assumption on same gap must not overwrite verified evidence_type or lower entry confidence
        p3, c3 = record_learner_observation(
            self.user, 'tutor', evidence_type='ai_inferred',
            topic_slug='stack', gap='empty-stack', idempotency_key='inf-key'
        )
        self.assertTrue(c3)
        self.assertEqual(p3.inferred_obs_count, 1)
        self.assertEqual(p3.knowledge_gaps[0]['evidence_type'], 'verified_submission')
        self.assertEqual(p3.knowledge_gaps[0]['confidence'], 0.95)
        self.assertEqual(LearnerObservation.objects.filter(user=self.user, mode='tutor').count(), 2)

    def test_learner_profile_api_enforces_ownership(self):
        from .learner import record_learner_observation
        record_learner_observation(
            self.other, 'debug', evidence_type='verified_submission',
            mistake='other_secret_mistake', idempotency_key='other-1'
        )

        anon = APIClient()
        self.assertEqual(anon.get('/api/ai/learner-profiles/').status_code, status.HTTP_401_UNAUTHORIZED)

        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.get('/api/ai/learner-profiles/debug/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['mode'], 'debug')
        self.assertEqual(res.data['recurring_mistakes'], [])

        all_res = client.get('/api/ai/learner-profiles/')
        self.assertEqual(all_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(all_res.data['profiles']), 5)


class ProblemDiagnosisEngineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='diag_user', email='diag@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Subarray Sum',
            slug='subarray-sum',
            description='Count subarrays summing to k.',
            constraints='1 <= n <= 10^5',
            difficulty='medium',
            is_active=True,
        )

    @patch('ai_engine.diagnosis.execute_with_fallback')
    def test_insufficient_evidence_skips_llm_and_profile_update(self, mock_llm):
        from .diagnosis import diagnose_learner_struggle
        from .models import LearnerObservation

        res = diagnose_learner_struggle(self.user, 'tutor', message='help', use_llm=True)
        self.assertEqual(res['category'], 'insufficient_evidence')
        self.assertFalse(res['sufficient_evidence'])
        self.assertLess(res['confidence'], 0.5)
        mock_llm.assert_not_called()
        self.assertEqual(LearnerObservation.objects.filter(user=self.user).count(), 0)

    def test_root_cause_classification_and_recurring_misconception_isolation(self):
        from .diagnosis import diagnose_learner_struggle
        from .learner import record_learner_observation

        # Seed recurring mistake ONLY in 'debug' mode
        record_learner_observation(
            self.user, 'debug', evidence_type='verified_submission',
            gap='implementation', mistake='loop bounds', idempotency_key='seed-1'
        )

        r_debug = diagnose_learner_struggle(
            self.user, 'debug',
            code='for i in range(len(a)+1): print(a[i])',
            error_output='IndexError: list index out of range',
            problem=self.problem,
        )
        self.assertEqual(r_debug['category'], 'implementation')
        self.assertTrue(r_debug['sufficient_evidence'])
        self.assertTrue(r_debug['is_recurring_misconception'])

        # Same category in 'analysis' mode should NOT be flagged recurring from 'debug'
        r_comp = diagnose_learner_struggle(
            self.user, 'analysis',
            message='Getting Time Limit Exceeded on n = 10^5 with nested loop',
            problem=self.problem,
        )
        self.assertEqual(r_comp['category'], 'complexity')
        self.assertFalse(r_comp['is_recurring_misconception'])

    @patch('ai_engine.diagnosis.execute_with_fallback')
    def test_llm_malformed_output_falls_back_safely_and_api_caches(self, mock_llm):
        mock_llm.return_value = AIResult(
            text='not valid json', provider='groq', model='llama-3.1-8b-instant'
        )
        client = APIClient()
        client.force_authenticate(user=self.user)
        payload = {
            'mode': 'mock_interview',
            'problem_id': self.problem.id,
            'message': 'My solution fails on empty array edge case',
            'use_llm': True,
        }
        res1 = client.post('/api/ai/diagnose/', payload, format='json')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data['category'], 'edge_case')
        self.assertEqual(res1.data['source'], 'heuristic')
        self.assertEqual(mock_llm.call_count, 1)

        # Second identical call hits 300s diagnosis cache -> no duplicate LLM call
        res2 = client.post('/api/ai/diagnose/', payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(mock_llm.call_count, 1)


class TeachingStrategyEngineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='strat_user', email='strat@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='3Sum',
            slug='three-sum',
            description='Find all unique triplets summing to zero.',
            difficulty='medium',
            is_active=True,
        )

    def test_strategy_matches_diagnosed_weaknesses_and_modes(self):
        from .strategy import select_teaching_strategy

        s_insuff = select_teaching_strategy(
            self.user, 'tutor', diagnosis={'category': 'insufficient_evidence', 'sufficient_evidence': False}
        )
        self.assertEqual(s_insuff['strategy'], 'socratic_question')

        s_edge = select_teaching_strategy(
            self.user, 'tutor', diagnosis={'category': 'edge_case', 'sufficient_evidence': True}
        )
        self.assertEqual(s_edge['strategy'], 'counterexample')

        s_comp = select_teaching_strategy(
            self.user, 'analysis', diagnosis={'category': 'complexity', 'sufficient_evidence': True}
        )
        self.assertEqual(s_comp['strategy'], 'complexity_analysis')

        s_dbg = select_teaching_strategy(
            self.user, 'debug', diagnosis={'category': 'implementation', 'sufficient_evidence': True}
        )
        self.assertEqual(s_dbg['strategy'], 'debugging_guidance')

        s_mi = select_teaching_strategy(
            self.user, 'mock_interview', diagnosis={'category': 'pattern_recognition', 'sufficient_evidence': True}
        )
        self.assertEqual(s_mi['strategy'], 'socratic_question')
        self.assertFalse(s_mi['allow_full_solution'])

    def test_progressive_hint_escalation_and_depth_adaptation(self):
        from .learner import record_learner_observation
        from .strategy import select_teaching_strategy

        s1 = select_teaching_strategy(self.user, 'tutor', problem=self.problem)
        self.assertEqual(s1['strategy'], 'progressive_hint')
        self.assertEqual(s1['hint_level'], 1)
        self.assertEqual(s1['explanation_depth'], 'foundational')
        self.assertFalse(s1['allow_full_solution'])

        AIRequest.objects.create(
            user=self.user, problem=self.problem, request_type='hint',
            user_input='hint 1', ai_response='sort first',
        )
        s2 = select_teaching_strategy(self.user, 'tutor', problem=self.problem)
        self.assertEqual(s2['hint_level'], 2)

        AIRequest.objects.create(
            user=self.user, problem=self.problem, request_type='hint',
            user_input='hint 2', ai_response='fix i and use two pointers',
        )
        record_learner_observation(
            self.user, 'tutor', evidence_type='verified_submission',
            progress_delta=0.80, idempotency_key='adv-1'
        )
        s3 = select_teaching_strategy(self.user, 'tutor', problem=self.problem)
        self.assertEqual(s3['hint_level'], 3)
        self.assertEqual(s3['explanation_depth'], 'advanced')

    @patch('ai_engine.services.execute_with_fallback')
    def test_call_ai_structured_injects_strategy_and_api_endpoint_works(self, mock_llm):
        from .services import call_ai_structured
        mock_llm.return_value = AIResult(
            text='Consider what happens when nums is empty.',
            provider='groq', model='llama-3.1-8b-instant',
        )
        call_ai_structured(
            'hint',
            'My code fails on empty array edge case',
            problem=self.problem,
            user=self.user,
        )
        sent_messages = mock_llm.call_args[0][0]
        self.assertIn('Teaching Strategy:', sent_messages[0]['content'])
        self.assertEqual(mock_llm.call_count, 1)

        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post(
            '/api/ai/strategy/',
            {'mode': 'debug', 'problem_id': self.problem.id, 'error_output': 'IndexError: out of range'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['strategy'], 'debugging_guidance')


class ActiveLearningEngineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='act_user', email='act@example.com', password='Password123!'
        )
        self.other = User.objects.create_user(
            username='act_other', email='act_other@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Max Subarray',
            slug='max-subarray',
            description='Find largest sum subarray.',
            difficulty='easy',
            is_active=True,
        )

    def test_independent_vs_assisted_and_difficulty_progression(self):
        client = APIClient()
        client.force_authenticate(user=self.user)

        # 1st exercise -> independent pass
        s1 = client.post(
            '/api/ai/active-learning/start/',
            {'mode': 'tutor', 'topic_slug': 'arrays', 'diagnosis_category': 'complexity'},
            format='json',
        )
        self.assertEqual(s1.status_code, status.HTTP_200_OK)
        a1_id = s1.data['exercise']['attempt_id']
        p1_prompt = s1.data['exercise']['prompt']

        r1 = client.post(
            '/api/ai/active-learning/submit/',
            {'attempt_id': a1_id, 'answer': 'Use a hash set for O(1) lookup instead of O(n^2) on 10^5 inputs.', 'hints_used': 0},
            format='json',
        )
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertTrue(r1.data['is_correct'])
        self.assertTrue(r1.data['is_independent'])
        self.assertEqual(r1.data['current_difficulty'], 'easy')

        # 2nd exercise -> must not repeat prompt, 2nd independent pass advances difficulty to medium
        s2 = client.post(
            '/api/ai/active-learning/start/',
            {'mode': 'tutor', 'topic_slug': 'arrays', 'diagnosis_category': 'complexity'},
            format='json',
        )
        self.assertNotEqual(s2.data['exercise']['prompt'], p1_prompt)
        a2_id = s2.data['exercise']['attempt_id']
        r2 = client.post(
            '/api/ai/active-learning/submit/',
            {'attempt_id': a2_id, 'answer': 'Final total is 4 and empty list returns 0 safely.', 'hints_used': 0},
            format='json',
        )
        self.assertTrue(r2.data['is_independent'])
        self.assertEqual(r2.data['current_difficulty'], 'medium')

        # 3rd exercise with hint -> assisted pass (is_independent=False)
        s3 = client.post(
            '/api/ai/active-learning/start/',
            {'mode': 'tutor', 'topic_slug': 'arrays', 'diagnosis_category': 'complexity'},
            format='json',
        )
        a3_id = s3.data['exercise']['attempt_id']
        r3 = client.post(
            '/api/ai/active-learning/submit/',
            {'attempt_id': a3_id, 'answer': 'Maintain invariant with prefix sum and O(n) time.', 'hints_used': 1},
            format='json',
        )
        self.assertTrue(r3.data['is_correct'])
        self.assertFalse(r3.data['is_independent'])
        self.assertEqual(r3.data['assisted_passes'], 1)

    def test_active_learning_ownership_and_empty_answer_rejection(self):
        client = APIClient()
        client.force_authenticate(user=self.user)
        s = client.post('/api/ai/active-learning/start/', {'mode': 'debug', 'topic_slug': 'dp'}, format='json')
        attempt_id = s.data['exercise']['attempt_id']

        # Empty answer -> 400
        bad = client.post('/api/ai/active-learning/submit/', {'attempt_id': attempt_id, 'answer': '   '}, format='json')
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Other user -> 404
        other_client = APIClient()
        other_client.force_authenticate(user=self.other)
        forbidden = other_client.post(
            '/api/ai/active-learning/submit/',
            {'attempt_id': attempt_id, 'answer': 'O(n) solution with base case.'},
            format='json',
        )
        self.assertEqual(forbidden.status_code, status.HTTP_404_NOT_FOUND)


class LearningEvaluationEngineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='eval_user', email='eval@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Merge Intervals',
            slug='merge-intervals',
            description='Merge overlapping intervals.',
            difficulty='medium',
            is_active=True,
        )

    def test_volume_without_verified_assessments_yields_zero_evaluation(self):
        from .evaluation import evaluate_mode_learning
        from .learner import record_learner_observation

        for i in range(5):
            record_learner_observation(
                self.user, 'tutor', evidence_type='ai_inferred',
                skill='sorting', progress_delta=0.1, idempotency_key=f'vol-{i}'
            )

        ev = evaluate_mode_learning(self.user, 'tutor')
        self.assertEqual(ev['total_evaluated_attempts'], 0)
        self.assertEqual(ev['evaluation_score'], 0.0)
        self.assertEqual(ev['verified_evidence_ratio'], 0.0)

    def test_mode_isolation_trend_and_api_evaluation(self):
        from .evaluation import evaluate_mode_learning
        from .models import ActiveExerciseAttempt, ActiveLearningSession

        sess = ActiveLearningSession.objects.create(
            user=self.user, mode='tutor', topic_slug='intervals', current_difficulty='medium'
        )
        # Earlier 2 failures, recent 2 independent passes -> trend='improving'
        for idx in range(2):
            ActiveExerciseAttempt.objects.create(
                session=sess, user=self.user, problem=self.problem,
                exercise_type='independent_exercise', difficulty='medium',
                prompt=f'fail-{idx}', hints_used=1, attempts_count=2,
                is_correct=False, is_independent=False,
            )
        for idx in range(2):
            ActiveExerciseAttempt.objects.create(
                session=sess, user=self.user, problem=self.problem,
                exercise_type='independent_exercise', difficulty='medium',
                prompt=f'pass-{idx}', hints_used=0, attempts_count=1,
                is_correct=True, is_independent=True,
            )

        ev_tutor = evaluate_mode_learning(self.user, 'tutor')
        ev_debug = evaluate_mode_learning(self.user, 'debug')

        self.assertEqual(ev_tutor['total_evaluated_attempts'], 4)
        self.assertEqual(ev_tutor['independent_pass_rate'], 0.5)
        self.assertEqual(ev_tutor['unseen_problem_pass_rate'], 0.5)
        self.assertEqual(ev_tutor['trend'], 'improving')
        self.assertGreater(ev_tutor['evaluation_score'], 0.4)
        self.assertEqual(ev_debug['total_evaluated_attempts'], 0)
        self.assertEqual(ev_debug['evaluation_score'], 0.0)

        client = APIClient()
        client.force_authenticate(user=self.user)
        res_all = client.get('/api/ai/evaluate/')
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_all.data['modes']), 5)
        self.assertEqual(res_all.data['summary']['evaluated_modes_count'], 1)

        res_tutor = client.get('/api/ai/evaluate/tutor/')
        self.assertEqual(res_tutor.status_code, status.HTTP_200_OK)
        self.assertEqual(res_tutor.data['trend'], 'improving')


class PatternIntelligenceTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='pat_user', email='pat@example.com', password='Password123!'
        )

    def test_multi_pattern_classification_and_taxonomy_validation(self):
        from .patterns import PATTERN_TAXONOMY, identify_problem_patterns

        res = identify_problem_patterns(
            statement='Find the longest contiguous subarray with prefix sum equal to k.',
            constraints='1 <= nums.length <= 10^5',
        )
        slugs = [p['slug'] for p in res['patterns']]
        self.assertTrue(all(s in PATTERN_TAXONOMY for s in slugs))
        self.assertIn('sliding_window', slugs)
        self.assertIn('prefix_sum', slugs)
        self.assertTrue(len(res['prerequisites']) >= 1)

    def test_prerequisites_related_problems_progression_and_api(self):
        from dsa.models import Submission, Tag
        from .diagnosis import diagnose_learner_struggle

        tag = Tag.objects.create(name='Sliding Window')
        p_hard = Problem.objects.create(
            title='Min Window Substring', slug='min-window',
            description='Longest/minimum substring window.', difficulty='hard', is_active=True
        )
        p_easy = Problem.objects.create(
            title='Max Avg Subarray', slug='max-avg-subarray',
            description='Contiguous subarray window.', difficulty='easy', is_active=True
        )
        p_med = Problem.objects.create(
            title='Longest Substring', slug='longest-substring',
            description='Sliding window substring.', difficulty='medium', is_active=True
        )
        for p in (p_hard, p_easy, p_med):
            p.tags.add(tag)

        # Solve easy problem -> excluded from related_problems
        Submission.objects.create(user=self.user, problem=p_easy, code='x', language='python', status='accepted')

        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post(
            '/api/ai/patterns/',
            {'statement': 'Find longest contiguous substring window', 'constraints': '1 <= n <= 10^5'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['primary_pattern'], 'sliding_window')
        self.assertIn('hashing', res.data['missing_prerequisites'])
        related_diffs = [r['difficulty'] for r in res.data['related_problems']]
        self.assertEqual(related_diffs, ['medium', 'hard'])

        # Diagnosis integration for pattern_recognition
        diag = diagnose_learner_struggle(
            self.user, 'tutor',
            message='Which pattern should I use for this contiguous subarray problem?',
            problem=p_med,
        )
        self.assertEqual(diag['category'], 'pattern_recognition')
        self.assertIn('identified_patterns', diag)
        self.assertIn('missing_prerequisites', diag)


class MisconceptionKnowledgeBaseTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='misc_user', email='misc@example.com', password='Password123!'
        )

    def test_search_and_admin_only_creation(self):
        client = APIClient()
        client.force_authenticate(user=self.user)

        res = client.get('/api/ai/misconceptions/?topic=arrays&difficulty=easy')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(res.data['count'], 1)

        forbidden = client.post('/api/ai/misconceptions/', {'slug': 'x', 'title': 'x'}, format='json')
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

    def test_evidence_gated_matching_strategy_remediation_and_resolution(self):
        from .diagnosis import diagnose_learner_struggle
        from .misconceptions import match_misconception, verify_misconception_remediation
        from .models import LearnerMisconception
        from .strategy import select_teaching_strategy

        # Weak/generic input must NOT match a misconception
        self.assertIsNone(match_misconception(message='wrong'))

        # Strong evidence matches off-by-one-array-bounds and records in debug mode only
        diag = diagnose_learner_struggle(
            self.user, 'debug',
            code='for i in range(len(arr)+1): print(arr[i])',
            error_output='IndexError: list index out of range',
            update_profile=True,
        )
        self.assertIn('matched_misconception', diag)
        self.assertEqual(diag['matched_misconception']['slug'], 'off-by-one-array-bounds')

        lm = LearnerMisconception.objects.get(user=self.user, mode='debug')
        self.assertEqual(lm.status, 'active')
        self.assertEqual(LearnerMisconception.objects.filter(user=self.user, mode='tutor').count(), 0)

        # Teaching Strategy Engine surfaces remediation_guidance
        strat = select_teaching_strategy(self.user, 'debug', diagnosis=diag)
        self.assertTrue(strat['remediation_guidance'])
        self.assertIn('Remediation focus:', strat['directive'])

        # Follow-up independent passes resolve the misconception (1 -> remediated, 2 -> resolved)
        verify_misconception_remediation(self.user, 'debug', topic_slug='arrays', passed_independently=True)
        lm.refresh_from_db()
        self.assertEqual(lm.status, 'remediated')

        verify_misconception_remediation(self.user, 'debug', topic_slug='arrays', passed_independently=True)
        lm.refresh_from_db()
        self.assertEqual(lm.status, 'resolved')
        self.assertIsNotNone(lm.resolved_at)


class CodeVerificationIntelligenceTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='ver_user', email='ver@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Sum Pair',
            slug='sum-pair',
            description='Add two numbers.',
            constraints='negative values allowed',
            difficulty='easy',
            is_active=True,
        )

    @patch('ai_engine.verification.execute_in_sandbox')
    def test_hidden_case_redaction_generated_edge_cases_and_debug_profile_update(self, mock_exec):
        from .models import LearnerModeProfile

        mock_exec.return_value = {
            'status': '0',
            'failure_category': 'passed',
            'program_output': '99\n',  # mismatches hidden expected '10' -> wrong_answer
            'compiler_error': '',
            'time': '0.01',
            'memory': 1024,
        }
        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post(
            '/api/ai/verify-code/',
            {
                'mode': 'debug',
                'problem_id': self.problem.id,
                'code': 'print(99)',
                'language': 'python',
                'test_cases': [{'stdin': '4 6\n', 'expected_output': '10', 'hidden': True}],
                'include_generated_edge_cases': True,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.data['overall_passed'])
        self.assertFalse(res.data['proof_of_correctness'])
        self.assertEqual(res.data['failure_category'], 'wrong_answer')
        # Hidden case must redact expected_output and actual_output
        self.assertEqual(res.data['results'][0]['expected_output'], '[hidden]')
        self.assertEqual(res.data['results'][0]['actual_output'], '[hidden]')
        # Generated edge cases are included and marked is_generated=True
        self.assertTrue(any(r['is_generated'] for r in res.data['results']))

        profile = LearnerModeProfile.objects.get(user=self.user, mode='debug')
        self.assertGreaterEqual(profile.verified_obs_count, 1)

    @patch('ai_engine.verification.execute_in_sandbox')
    def test_generated_cases_alone_never_prove_correctness(self, mock_exec):
        mock_exec.return_value = {
            'status': '0',
            'failure_category': 'passed',
            'program_output': '0\n',
            'compiler_error': '',
            'time': '0.01',
            'memory': 1024,
        }
        from .verification import verify_code_against_cases
        res = verify_code_against_cases(
            code='print(0)',
            language='python',
            test_cases=[],
            problem=self.problem,
            include_generated_edge_cases=True,
        )
        self.assertFalse(res['proof_of_correctness'])


class DeliberatePracticeEngineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='prac_user', email='prac@example.com', password='Password123!'
        )

    def test_prioritizes_active_misconception_and_isolates_history_by_mode(self):
        from .misconceptions import ensure_default_misconceptions, record_learner_misconception
        from .models import MisconceptionEntry

        ensure_default_misconceptions()
        misc = MisconceptionEntry.objects.get(slug='off-by-one-array-bounds')
        record_learner_misconception(self.user, 'debug', misc, confidence=0.85)

        client = APIClient()
        client.force_authenticate(user=self.user)

        # Debug mode targets the active misconception
        r_dbg = client.post('/api/ai/practice/start/', {'mode': 'debug'}, format='json')
        self.assertEqual(r_dbg.status_code, status.HTTP_200_OK)
        self.assertEqual(r_dbg.data['misconception_slug'], 'off-by-one-array-bounds')
        self.assertIn('misconception_reassessment:', r_dbg.data['focus_reason'])

        # Tutor mode has no misconception -> remains isolated
        r_tut = client.post('/api/ai/practice/start/', {'mode': 'tutor'}, format='json')
        self.assertIsNone(r_tut.data['misconception_slug'])

        # History is strictly mode-isolated
        h_dbg = client.get('/api/ai/practice/history/?mode=debug')
        h_tut = client.get('/api/ai/practice/history/?mode=tutor')
        self.assertEqual(h_dbg.data['mode'], 'debug')
        self.assertEqual(h_tut.data['mode'], 'tutor')
        self.assertEqual(len(h_dbg.data['sessions']), 1)
        self.assertEqual(len(h_tut.data['sessions']), 1)
        self.assertNotEqual(h_dbg.data['sessions'][0]['id'], h_tut.data['sessions'][0]['id'])

    def test_spaced_repetition_and_assisted_vs_independent_practice_submit(self):
        from datetime import timedelta
        from django.utils import timezone
        from analytics.models import TopicMastery

        TopicMastery.objects.create(
            user=self.user,
            topic_slug='sliding-window',
            topic_name='Sliding Window',
            interval_days=1,
            next_review_at=timezone.now() - timedelta(hours=1),
            recommended_difficulty='easy',
        )

        client = APIClient()
        client.force_authenticate(user=self.user)
        start = client.post('/api/ai/practice/start/', {'mode': 'tutor'}, format='json')
        self.assertEqual(start.data['focus_reason'], 'spaced_repetition_due:sliding-window')
        aid = start.data['exercise']['attempt_id']

        # Assisted pass -> interval_days must stay 1
        sub_assisted = client.post(
            '/api/ai/practice/submit/',
            {'attempt_id': aid, 'answer': 'Use hash set and O(n) sliding window for 10^5.', 'hints_used': 1},
            format='json',
        )
        self.assertEqual(sub_assisted.status_code, status.HTTP_200_OK)
        self.assertFalse(sub_assisted.data['is_independent'])
        self.assertEqual(sub_assisted.data['spaced_repetition_interval_days'], 1)

        # Next exercise with independent pass -> interval_days advances to 3
        start2 = client.post('/api/ai/practice/start/', {'mode': 'tutor'}, format='json')
        aid2 = start2.data['exercise']['attempt_id']
        sub_indep = client.post(
            '/api/ai/practice/submit/',
            {'attempt_id': aid2, 'answer': 'Total is 4 and empty input returns 0 safely.', 'hints_used': 0},
            format='json',
        )
        self.assertTrue(sub_indep.data['is_independent'])
        self.assertEqual(sub_indep.data['spaced_repetition_interval_days'], 3)


class ConfidenceAndUncertaintyTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='unc_user', email='unc@example.com', password='Password123!'
        )
        self.problem = Problem.objects.create(
            title='Two Sum',
            slug='two-sum-unc',
            description='Find two indices.',
            constraints='1 <= n <= 10^5',
            difficulty='easy',
            is_active=True,
        )

    def test_ambiguous_input_requires_clarification_and_blocks_profile_update(self):
        from .diagnosis import diagnose_learner_struggle
        from .models import LearnerObservation

        diag = diagnose_learner_struggle(self.user, 'tutor', message='fix it', update_profile=True)
        self.assertEqual(diag['epistemic_status'], 'unknown')
        self.assertEqual(diag['uncertainty_level'], 'high')
        self.assertTrue(diag['needs_clarification'])
        self.assertTrue(len(diag['clarification_questions']) >= 1)
        self.assertEqual(LearnerObservation.objects.filter(user=self.user).count(), 0)

    def test_manageable_medium_uncertainty_does_not_block_response(self):
        from .diagnosis import diagnose_learner_struggle
        from .strategy import select_teaching_strategy

        diag = diagnose_learner_struggle(
            self.user, 'tutor',
            message='Which pattern should I use for finding a pair in this array?',
            problem=self.problem,
            update_profile=False,
        )
        self.assertEqual(diag['epistemic_status'], 'inferred')
        self.assertEqual(diag['uncertainty_level'], 'medium')
        self.assertFalse(diag['needs_clarification'])

        strat = select_teaching_strategy(self.user, 'tutor', diagnosis=diag, problem=self.problem)
        self.assertEqual(strat['strategy'], 'progressive_hint')
        self.assertIn('Acknowledge uncertainty explicitly', strat['directive'])

    def test_conflicting_evidence_penalizes_confidence_and_protects_profile(self):
        from .diagnosis import diagnose_learner_struggle
        from .models import LearnerObservation

        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.post(
            '/api/ai/uncertainty/',
            {
                'mode': 'debug',
                'problem_id': self.problem.id,
                'message': 'My code has no loops and is O(1) time',
                'code': 'for i in range(len(nums)):\n    print(nums[i])',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['has_conflict'])
        self.assertFalse(res.data['allow_profile_update'])

        diag = diagnose_learner_struggle(
            self.user, 'debug',
            message='My code has no loops and is O(1) time',
            code='for i in range(len(nums)):\n    print(nums[i])',
            problem=self.problem,
            update_profile=True,
        )
        self.assertTrue(diag['has_conflict'])
        self.assertEqual(LearnerObservation.objects.filter(user=self.user).count(), 0)

    @patch('ai_engine.diagnosis.execute_with_fallback')
    def test_llm_overconfident_output_is_capped_by_evidence(self, mock_llm):
        import json
        from .diagnosis import diagnose_learner_struggle

        mock_llm.return_value = AIResult(
            text=json.dumps({
                'category': 'conceptual',
                'symptom': 'unclear',
                'root_cause': 'missing concept',
                'evidence': ['user asked'],
                'confidence': 0.99,
                'recommended_next_step': 'review',
            }),
            provider='groq',
            model='llama-3.1-8b-instant',
        )
        diag = diagnose_learner_struggle(
            self.user, 'tutor',
            message='Why does hash map lookup work faster than sorting here?',
            problem=self.problem,
            use_llm=True,
            update_profile=False,
        )
        # No code and no error_output -> evidence_confidence is 0.50 (0.15 base + 0.15 problem + 0.20 message)
        self.assertLessEqual(diag['confidence'], 0.55)


class LearningExperimentationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='exp_user', email='exp@example.com', password='Password123!'
        )

    def test_deterministic_assignment_and_underpowered_experiment_does_not_override_strategy(self):
        from .experiments import analyze_experiment, assign_experiment_variant, record_experiment_outcome
        from .models import TeachingExperiment
        from .strategy import select_teaching_strategy

        exp = TeachingExperiment.objects.create(
            slug='counterexample-vs-hint',
            version='v1',
            title='Counterexample vs Progressive Hint for Edge Cases',
            hypothesis='Counterexamples improve independent pass rate over progressive hints.',
            mode='tutor',
            target_weakness='pattern_recognition',
            control_strategy='progressive_hint',
            treatment_strategy='counterexample',
        )
        e1 = assign_experiment_variant(exp, self.user, 'tutor')
        e2 = assign_experiment_variant(exp, self.user, 'tutor')
        self.assertEqual(e1.id, e2.id)
        self.assertEqual(e1.variant, e2.variant)

        # Record only 2 outcomes -> underpowered
        _, c1 = record_experiment_outcome(e1, passed_independently=True, idempotency_key='o-1')
        _, c2 = record_experiment_outcome(e1, passed_independently=True, idempotency_key='o-1')
        self.assertTrue(c1)
        self.assertFalse(c2)

        report = analyze_experiment(exp)
        self.assertFalse(report['is_statistically_meaningful'])
        self.assertTrue(any('Underpowered' in lim for lim in report['limitations']))

        strat = select_teaching_strategy(
            self.user, 'tutor', diagnosis={'category': 'pattern_recognition', 'sufficient_evidence': True}
        )
        self.assertFalse(strat['experiment_validated'])
        self.assertEqual(strat['strategy'], 'progressive_hint')

    def test_statistically_meaningful_experiment_updates_strategy_and_api(self):
        from .experiments import analyze_experiment, record_experiment_outcome
        from .models import ExperimentExposure, TeachingExperiment
        from .strategy import select_teaching_strategy

        exp = TeachingExperiment.objects.create(
            slug='walkthrough-vs-hint',
            version='v1',
            title='Walkthrough vs Hint for Pattern Recognition',
            hypothesis='Algorithm walkthroughs yield higher independent pass rates.',
            mode='tutor',
            target_weakness='pattern_recognition',
            control_strategy='progressive_hint',
            treatment_strategy='algorithm_walkthrough',
        )
        # 12 control (2/12 pass) vs 12 treatment (11/12 pass) -> statistically significant lift
        for i in range(12):
            u_c = User.objects.create_user(username=f'ctrl_{i}', email=f'ctrl_{i}@ex.com', password='P!')
            exp_c = ExperimentExposure.objects.create(
                experiment=exp, user=u_c, mode='tutor', variant='control', strategy_assigned='progressive_hint'
            )
            record_experiment_outcome(
                exp_c, passed_independently=(i < 2), retention_passed=(i < 2),
                unseen_transfer_passed=(i < 1), reasoning_score=0.4, difficulty='medium'
            )

            u_t = User.objects.create_user(username=f'trt_{i}', email=f'trt_{i}@ex.com', password='P!')
            exp_t = ExperimentExposure.objects.create(
                experiment=exp, user=u_t, mode='tutor', variant='treatment', strategy_assigned='algorithm_walkthrough'
            )
            record_experiment_outcome(
                exp_t, passed_independently=(i < 11), retention_passed=(i < 10),
                unseen_transfer_passed=(i < 9), reasoning_score=0.9, difficulty='medium'
            )

        client = APIClient()
        client.force_authenticate(user=self.user)
        res = client.get(f'/api/ai/experiments/{exp.slug}/analyze/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['is_statistically_meaningful'])
        self.assertEqual(res.data['winning_strategy'], 'algorithm_walkthrough')
        self.assertGreater(res.data['lift'], 0.5)
        self.assertIn('medium', res.data['by_difficulty'])

        strat = select_teaching_strategy(
            self.user, 'tutor', diagnosis={'category': 'pattern_recognition', 'sufficient_evidence': True}
        )
        self.assertTrue(strat['experiment_validated'])
        self.assertEqual(strat['strategy'], 'algorithm_walkthrough')
