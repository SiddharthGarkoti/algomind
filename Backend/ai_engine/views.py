from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from users.throttles import AIThrottle

from dsa.models import Problem
from .models import AIRequest
from .serializers import (
    AIRequestSerializer,
    DiagnoseRequestSerializer,
    ActiveLearningStartSerializer,
    ActiveLearningSubmitSerializer,
)
from .services import call_ai_structured, generate_plan


class _BaseAIView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]
    request_type = ''
    use_pro      = False

    def post(self, request):
        serializer = AIRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        message      = serializer.validated_data['message']
        problem_id   = serializer.validated_data.get('problem_id')
        code         = serializer.validated_data.get('code', '')
        language     = serializer.validated_data.get('language', '')
        error_output = serializer.validated_data.get('error_output', '')
        problem      = None

        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        is_pro = self.use_pro or (getattr(request.user, 'plan_tier', 'basic') in ('plus', 'pro'))
        try:
            ai_result = call_ai_structured(
                self.request_type,
                message,
                problem=problem,
                user=request.user,
                is_pro=is_pro,
                code=code,
                language=language,
                error_output=error_output,
            )
        except RuntimeError as exc:
            AIRequest.objects.create(
                user=request.user,
                problem=problem,
                request_type=self.request_type,
                user_input=message,
                ai_response='',
                status='error',
            )
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        ai_req = AIRequest.objects.create(
            user=request.user,
            problem=problem,
            request_type=self.request_type,
            user_input=message,
            ai_response=ai_result.text,
            provider=ai_result.provider,
            model_name=ai_result.model,
            prompt_tokens=ai_result.prompt_tokens,
            completion_tokens=ai_result.completion_tokens,
            latency_ms=ai_result.latency_ms,
            status=ai_result.status,
        )

        from .learner import record_learner_observation
        topic_slug = problem.slug if problem else ''
        record_learner_observation(
            request.user,
            self.request_type,
            evidence_type='interaction',
            topic_slug=topic_slug,
            skill=topic_slug,
            gap=topic_slug if self.request_type in ('hint', 'debug') and topic_slug else '',
            progress_delta=0.02,
            idempotency_key=f'ai_req:{ai_req.id}',
            metadata={'problem_id': problem.id if problem else None},
        )

        return Response({'response': ai_result.text})


class HintView(_BaseAIView):
    request_type = 'hint'


class ExplainView(_BaseAIView):
    request_type = 'explain'


class DebugView(_BaseAIView):
    request_type = 'debug'


# ── Plan generation ───────────────────────────────────────────────────────────

class GeneratePlanView(APIView):
    """
    POST /api/ai/generate-plan/
    Body: { intensity: 'Light'|'Balanced'|'Intense' }
    Fetches the user's weak areas from analytics and uses AI to build a plan.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        intensity = request.data.get('intensity', 'Balanced')
        if intensity not in ('Light', 'Balanced', 'Intense'):
            intensity = 'Balanced'

        # Gather weak areas from platform topic stats
        from analytics.models import PlatformProfile, TopicStats
        from django.db.models import Q

        profiles = PlatformProfile.objects.filter(user=request.user).prefetch_related('topic_stats', 'stats')

        weak_areas = []
        topic_map: dict[str, dict] = {}

        # LeetCode priority, then Codeforces
        for priority in ('leetcode', 'codeforces'):
            for prof in profiles:
                if prof.platform_name != priority:
                    continue
                for ts in prof.topic_stats.order_by('problems_solved'):
                    slug = ts.topic_slug
                    if slug not in topic_map:
                        topic_map[slug] = {
                            'topic_name':     ts.topic_name,
                            'problems_solved': ts.problems_solved,
                            'platform':       prof.platform_name,
                        }

        weak_areas = sorted(topic_map.values(), key=lambda x: x['problems_solved'])[:5]

        # Aggregate user stats
        total_solved = easy = medium = hard = rating = 0
        for prof in profiles:
            s = getattr(prof, 'stats', None)
            if s:
                total_solved += s.problems_solved
                easy         += s.easy_solved
                medium        += s.medium_solved
                hard          += s.hard_solved
                rating         = max(rating, s.rating)

        user_stats = {
            'total_solved': total_solved,
            'easy_solved':  easy,
            'medium_solved': medium,
            'hard_solved':  hard,
            'rating':       rating,
        }

        plan = generate_plan(weak_areas, intensity, user_stats)
        return Response(plan)


class TTSView(APIView):
    """
    POST /api/ai/tts/
    Body: { text: '...', voice?: 'milo'|'kabir'|'payal'|'arthur'|'david'|'charlotte', pacing?: 1.0 }
    Synthesizes speech using the IMAIRA+-ported Edge TTS engine (cached MP3s) with clean browser fallback.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        text = str(request.data.get('text', '') or '').strip()
        if not text:
            return Response({'detail': 'text is required.'}, status=status.HTTP_400_BAD_REQUEST)
        voice = str(request.data.get('voice', 'milo') or 'milo')
        pacing = request.data.get('pacing', 1.0)
        from .speech import synthesize_speech
        result = synthesize_speech(text, voice=voice, pacing=pacing)
        return Response(result)


class STTView(APIView):
    """
    POST /api/ai/stt/
    Multipart: audio=<file>, context=<topic name>
    Transcribes voice questions using Groq Whisper (primary) or Gemini dialect-neutral STT (IMAIRA+ port).
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        audio = request.FILES.get('audio')
        if not audio:
            return Response({'detail': 'audio file is required.'}, status=status.HTTP_400_BAD_REQUEST)
        context = str(request.data.get('context', '') or '').strip()
        from .speech import transcribe_speech
        result = transcribe_speech(audio, context=context)
        return Response(result)


class LearnerProfileView(APIView):
    """
    GET /api/ai/learner-profiles/
    GET /api/ai/learner-profiles/<mode>/
    Returns mode-isolated learner profiles owned by the authenticated user.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, mode=None):
        from .learner import resolve_mode
        from .models import LearnerModeProfile, LEARNER_MODES

        valid_modes = {m for m, _ in LEARNER_MODES}
        if mode is not None:
            resolved = resolve_mode(mode)
            if mode not in valid_modes and resolved not in valid_modes:
                return Response({'detail': 'Invalid learner mode.'}, status=status.HTTP_400_BAD_REQUEST)
            p, _ = LearnerModeProfile.objects.get_or_create(user=request.user, mode=resolved)
            return Response(self._serialize(p))

        profiles = [
            self._serialize(LearnerModeProfile.objects.get_or_create(user=request.user, mode=m)[0])
            for m, _ in LEARNER_MODES
        ]
        return Response({'profiles': profiles})

    @staticmethod
    def _serialize(p):
        return {
            'mode': p.mode,
            'skills': p.skills,
            'knowledge_gaps': p.knowledge_gaps,
            'recurring_mistakes': p.recurring_mistakes,
            'demonstrated_abilities': p.demonstrated_abilities,
            'progress_score': p.progress_score,
            'confidence': p.confidence,
            'verified_obs_count': p.verified_obs_count,
            'inferred_obs_count': p.inferred_obs_count,
            'interaction_count': p.interaction_count,
            'updated_at': p.updated_at,
        }


class DiagnoseView(APIView):
    """
    POST /api/ai/diagnose/
    Runs MILO's Problem Diagnosis Engine across any of the 5 modes.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        serializer = DiagnoseRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        problem = None
        if d.get('problem_id'):
            try:
                problem = Problem.objects.get(id=d['problem_id'], is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        from .diagnosis import diagnose_learner_struggle
        result = diagnose_learner_struggle(
            request.user,
            d['mode'],
            message=d.get('message', ''),
            code=d.get('code', ''),
            error_output=d.get('error_output', ''),
            problem=problem,
            use_llm=d.get('use_llm', False),
            update_profile=True,
        )
        return Response(result, status=status.HTTP_200_OK)


class LearningEvaluationView(APIView):
    """
    GET /api/ai/evaluate/
    GET /api/ai/evaluate/<mode>/
    Returns evidence-based learning evaluation per MILO mode for the authenticated user.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, mode=None):
        from .evaluation import evaluate_all_modes, evaluate_mode_learning
        from .learner import resolve_mode
        from .models import LEARNER_MODES

        valid_modes = {m for m, _ in LEARNER_MODES}
        if mode is not None:
            resolved = resolve_mode(mode)
            if mode not in valid_modes and resolved not in valid_modes:
                return Response({'detail': 'Invalid learner mode.'}, status=status.HTTP_400_BAD_REQUEST)
            return Response(evaluate_mode_learning(request.user, resolved))

        return Response(evaluate_all_modes(request.user))


class PatternIntelligenceView(APIView):
    """
    POST /api/ai/patterns/
    Identifies problem-solving patterns, prerequisites, missing prerequisites,
    and related problems in increasing difficulty.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        problem = None
        problem_id = request.data.get('problem_id')
        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        from .patterns import (
            check_pattern_prerequisites,
            find_related_problems,
            identify_problem_patterns,
        )
        pat = identify_problem_patterns(
            problem,
            statement=str(request.data.get('statement', '') or ''),
            constraints=str(request.data.get('constraints', '') or ''),
            examples=str(request.data.get('examples', '') or ''),
        )
        missing_prereqs = check_pattern_prerequisites(request.user, pat['prerequisites'])
        related = find_related_problems(
            request.user,
            problem=problem,
            pattern_slugs=[p['slug'] for p in pat['patterns']],
        )
        return Response({
            **pat,
            'missing_prerequisites': missing_prereqs,
            'related_problems': related,
        }, status=status.HTTP_200_OK)


class MisconceptionListCreateView(APIView):
    """
    GET  /api/ai/misconceptions/?topic=&pattern=&difficulty=&q=
    POST /api/ai/misconceptions/ (admin/staff only)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .misconceptions import search_misconceptions
        qs = search_misconceptions(
            topic=request.query_params.get('topic', ''),
            pattern=request.query_params.get('pattern', ''),
            difficulty=request.query_params.get('difficulty', ''),
            query=request.query_params.get('q', ''),
        )
        data = [
            {
                'slug': m.slug,
                'title': m.title,
                'topic': m.topic,
                'concept': m.concept,
                'pattern': m.pattern,
                'difficulty': m.difficulty,
                'explanation': m.explanation,
                'underlying_cause': m.underlying_cause,
                'corrective_approach': m.corrective_approach,
                'is_reviewed': m.is_reviewed,
            }
            for m in qs[:50]
        ]
        return Response({'misconceptions': data, 'count': len(data)})

    def post(self, request):
        if not (request.user.is_staff or request.user.is_superuser or getattr(request.user, 'is_admin', False)):
            return Response({'detail': 'Admin permission required.'}, status=status.HTTP_403_FORBIDDEN)

        from .models import MisconceptionEntry
        slug = str(request.data.get('slug', '') or '').strip().lower()
        title = str(request.data.get('title', '') or '').strip()
        topic = str(request.data.get('topic', '') or '').strip()
        concept = str(request.data.get('concept', '') or '').strip()
        explanation = str(request.data.get('explanation', '') or '').strip()
        underlying_cause = str(request.data.get('underlying_cause', '') or '').strip()
        corrective_approach = str(request.data.get('corrective_approach', '') or '').strip()
        if not all([slug, title, topic, concept, explanation, underlying_cause, corrective_approach]):
            return Response({'detail': 'Missing required misconception fields.'}, status=status.HTTP_400_BAD_REQUEST)
        if MisconceptionEntry.objects.filter(slug=slug).exists():
            return Response({'detail': 'Misconception slug already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        m = MisconceptionEntry.objects.create(
            slug=slug,
            title=title,
            topic=topic,
            concept=concept,
            pattern=str(request.data.get('pattern', '') or '').strip(),
            difficulty=str(request.data.get('difficulty', 'easy') or 'easy').lower(),
            keywords=request.data.get('keywords') or [],
            explanation=explanation,
            underlying_cause=underlying_cause,
            corrective_approach=corrective_approach,
        )
        return Response({'slug': m.slug, 'title': m.title}, status=status.HTTP_201_CREATED)


class MyMisconceptionsView(APIView):
    """GET /api/ai/misconceptions/my/?mode=debug"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .learner import resolve_mode
        from .models import LearnerMisconception
        qs = LearnerMisconception.objects.filter(user=request.user).select_related('misconception')
        mode = request.query_params.get('mode')
        if mode:
            qs = qs.filter(mode=resolve_mode(mode))
        return Response({
            'misconceptions': [
                {
                    'mode': lm.mode,
                    'slug': lm.misconception.slug,
                    'title': lm.misconception.title,
                    'status': lm.status,
                    'evidence_count': lm.evidence_count,
                    'confidence': lm.confidence,
                    'remediation_attempts': lm.remediation_attempts,
                    'follow_up_passes': lm.follow_up_passes,
                }
                for lm in qs
            ]
        })


class CodeVerificationView(APIView):
    """
    POST /api/ai/verify-code/
    Executes learner code in the isolated Judge0 sandbox against official/custom
    and optional constraint-generated edge cases, returning structured evidence.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        code = str(request.data.get('code', '') or '')
        language = str(request.data.get('language', 'python') or 'python')
        mode = str(request.data.get('mode', 'debug') or 'debug')
        if not code.strip():
            return Response({'detail': 'code is required.'}, status=status.HTTP_400_BAD_REQUEST)

        problem = None
        problem_id = request.data.get('problem_id')
        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        test_cases = request.data.get('test_cases') or []
        if not isinstance(test_cases, list):
            return Response({'detail': 'test_cases must be a list.'}, status=status.HTTP_400_BAD_REQUEST)

        from .verification import verify_code_against_cases
        report = verify_code_against_cases(
            code=code,
            language=language,
            test_cases=test_cases,
            problem=problem,
            include_generated_edge_cases=bool(request.data.get('include_generated_edge_cases', False)),
            user=request.user,
            mode=mode,
        )
        return Response(report, status=status.HTTP_200_OK)


class ExperimentListCreateView(APIView):
    """
    GET  /api/ai/experiments/
    POST /api/ai/experiments/ (admin/staff only)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import TeachingExperiment
        exps = TeachingExperiment.objects.all()[:50]
        return Response({
            'experiments': [
                {
                    'slug': e.slug,
                    'version': e.version,
                    'title': e.title,
                    'hypothesis': e.hypothesis,
                    'mode': e.mode,
                    'control_strategy': e.control_strategy,
                    'treatment_strategy': e.treatment_strategy,
                    'is_active': e.is_active,
                }
                for e in exps
            ]
        })

    def post(self, request):
        if not (request.user.is_staff or request.user.is_superuser or getattr(request.user, 'is_admin', False)):
            return Response({'detail': 'Admin permission required.'}, status=status.HTTP_403_FORBIDDEN)

        from .models import TeachingExperiment
        from .strategy import TEACHING_STRATEGIES
        slug = str(request.data.get('slug', '') or '').strip().lower()
        title = str(request.data.get('title', '') or '').strip()
        hypothesis = str(request.data.get('hypothesis', '') or '').strip()
        ctrl = str(request.data.get('control_strategy', '') or '').strip()
        trt = str(request.data.get('treatment_strategy', '') or '').strip()
        if not all([slug, title, hypothesis]) or ctrl not in TEACHING_STRATEGIES or trt not in TEACHING_STRATEGIES:
            return Response({'detail': 'Invalid experiment payload or strategy.'}, status=status.HTTP_400_BAD_REQUEST)
        if TeachingExperiment.objects.filter(slug=slug).exists():
            return Response({'detail': 'Experiment slug already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        exp = TeachingExperiment.objects.create(
            slug=slug,
            version=str(request.data.get('version', 'v1') or 'v1'),
            title=title,
            hypothesis=hypothesis,
            mode=str(request.data.get('mode', 'tutor') or 'tutor'),
            target_weakness=str(request.data.get('target_weakness', '') or ''),
            target_difficulty=str(request.data.get('target_difficulty', '') or ''),
            control_strategy=ctrl,
            treatment_strategy=trt,
        )
        return Response({'slug': exp.slug, 'version': exp.version}, status=status.HTTP_201_CREATED)


class ExperimentAnalyzeView(APIView):
    """GET /api/ai/experiments/<slug>/analyze/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, slug):
        from .experiments import analyze_experiment
        from .models import TeachingExperiment
        exp = TeachingExperiment.objects.filter(slug=slug).first()
        if not exp:
            return Response({'detail': 'Experiment not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(analyze_experiment(exp))


class DeliberatePracticeStartView(APIView):
    """POST /api/ai/practice/start/"""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        mode = str(request.data.get('mode', 'tutor') or 'tutor')
        try:
            limit = max(1, min(int(request.data.get('limit', 3)), 10))
        except (TypeError, ValueError):
            limit = 3
        from .practice import generate_deliberate_practice_session
        return Response(
            generate_deliberate_practice_session(request.user, mode=mode, limit=limit),
            status=status.HTTP_200_OK,
        )


class DeliberatePracticeSubmitView(APIView):
    """POST /api/ai/practice/submit/"""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        ser = ActiveLearningSubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        from .practice import submit_deliberate_practice
        try:
            result = submit_deliberate_practice(
                request.user,
                d['attempt_id'],
                d['answer'],
                hints_used=d.get('hints_used', 0),
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except LookupError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        return Response(result, status=status.HTTP_200_OK)


class DeliberatePracticeHistoryView(APIView):
    """GET /api/ai/practice/history/?mode=tutor"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        mode = str(request.query_params.get('mode', 'tutor') or 'tutor')
        from .practice import get_practice_history
        return Response(
            get_practice_history(request.user, mode=mode),
            status=status.HTTP_200_OK,
        )


class UncertaintyCheckView(APIView):
    """POST /api/ai/uncertainty/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        problem = None
        problem_id = request.data.get('problem_id')
        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        from .uncertainty import assess_input_uncertainty
        report = assess_input_uncertainty(
            request.user,
            str(request.data.get('mode', 'tutor') or 'tutor'),
            message=str(request.data.get('message', '') or ''),
            code=str(request.data.get('code', '') or ''),
            error_output=str(request.data.get('error_output', '') or ''),
            problem=problem,
        )
        return Response(report, status=status.HTTP_200_OK)


class ExperimentListCreateView(APIView):
    """
    GET  /api/ai/experiments/
    POST /api/ai/experiments/ (admin/staff only)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import TeachingExperiment
        exps = TeachingExperiment.objects.all()[:50]
        return Response({
            'experiments': [
                {
                    'slug': e.slug,
                    'version': e.version,
                    'title': e.title,
                    'hypothesis': e.hypothesis,
                    'mode': e.mode,
                    'control_strategy': e.control_strategy,
                    'treatment_strategy': e.treatment_strategy,
                    'is_active': e.is_active,
                }
                for e in exps
            ]
        })

    def post(self, request):
        if not (request.user.is_staff or request.user.is_superuser or getattr(request.user, 'is_admin', False)):
            return Response({'detail': 'Admin permission required.'}, status=status.HTTP_403_FORBIDDEN)

        from .models import TeachingExperiment
        from .strategy import TEACHING_STRATEGIES
        slug = str(request.data.get('slug', '') or '').strip().lower()
        title = str(request.data.get('title', '') or '').strip()
        hypothesis = str(request.data.get('hypothesis', '') or '').strip()
        ctrl = str(request.data.get('control_strategy', '') or '').strip()
        trt = str(request.data.get('treatment_strategy', '') or '').strip()
        if not all([slug, title, hypothesis]) or ctrl not in TEACHING_STRATEGIES or trt not in TEACHING_STRATEGIES:
            return Response({'detail': 'Invalid experiment payload or strategy.'}, status=status.HTTP_400_BAD_REQUEST)
        if TeachingExperiment.objects.filter(slug=slug).exists():
            return Response({'detail': 'Experiment slug already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        exp = TeachingExperiment.objects.create(
            slug=slug,
            version=str(request.data.get('version', 'v1') or 'v1'),
            title=title,
            hypothesis=hypothesis,
            mode=str(request.data.get('mode', 'tutor') or 'tutor'),
            target_weakness=str(request.data.get('target_weakness', '') or ''),
            target_difficulty=str(request.data.get('target_difficulty', '') or ''),
            control_strategy=ctrl,
            treatment_strategy=trt,
        )
        return Response({'slug': exp.slug, 'version': exp.version}, status=status.HTTP_201_CREATED)


class ExperimentAnalyzeView(APIView):
    """GET /api/ai/experiments/<slug>/analyze/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, slug):
        from .experiments import analyze_experiment
        from .models import TeachingExperiment
        exp = TeachingExperiment.objects.filter(slug=slug).first()
        if not exp:
            return Response({'detail': 'Experiment not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(analyze_experiment(exp))


class StrategyView(APIView):
    """
    POST /api/ai/strategy/
    Returns the structured teaching strategy decision for a given mode & context.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        serializer = DiagnoseRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        problem = None
        if d.get('problem_id'):
            try:
                problem = Problem.objects.get(id=d['problem_id'], is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        from .diagnosis import diagnose_learner_struggle
        from .strategy import select_teaching_strategy
        diag = diagnose_learner_struggle(
            request.user,
            d['mode'],
            message=d.get('message', ''),
            code=d.get('code', ''),
            error_output=d.get('error_output', ''),
            problem=problem,
            use_llm=False,
            update_profile=False,
        )
        decision = select_teaching_strategy(
            request.user,
            d['mode'],
            diagnosis=diag,
            problem=problem,
            message=d.get('message', ''),
        )
        return Response(decision, status=status.HTTP_200_OK)


class ActiveLearningStartView(APIView):
    """POST /api/ai/active-learning/start/"""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        ser = ActiveLearningStartSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        from .active_learning import start_or_continue_session
        session, attempt = start_or_continue_session(
            request.user,
            mode=d['mode'],
            topic_slug=d.get('topic_slug', ''),
            diagnosis_category=d.get('diagnosis_category', ''),
            difficulty=d.get('difficulty'),
        )
        return Response({
            'session': {
                'id': session.id,
                'mode': session.mode,
                'topic_slug': session.topic_slug,
                'current_difficulty': session.current_difficulty,
                'independent_passes': session.independent_passes,
                'assisted_passes': session.assisted_passes,
            },
            'exercise': {
                'attempt_id': attempt.id,
                'exercise_type': attempt.exercise_type,
                'difficulty': attempt.difficulty,
                'prompt': attempt.prompt,
                'problem_id': attempt.problem_id,
            },
        }, status=status.HTTP_200_OK)


class ActiveLearningSubmitView(APIView):
    """POST /api/ai/active-learning/submit/"""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        ser = ActiveLearningSubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        from .active_learning import submit_exercise_answer
        try:
            result = submit_exercise_answer(
                request.user,
                d['attempt_id'],
                d['answer'],
                hints_used=d.get('hints_used', 0),
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except LookupError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_404_NOT_FOUND)

        return Response(result, status=status.HTTP_200_OK)


class LearningEvaluationView(APIView):
    """
    GET /api/ai/evaluate/
    GET /api/ai/evaluate/<mode>/
    Returns evidence-based learning evaluation per MILO mode for the authenticated user.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, mode=None):
        from .evaluation import evaluate_all_modes, evaluate_mode_learning
        from .learner import resolve_mode
        from .models import LEARNER_MODES

        valid_modes = {m for m, _ in LEARNER_MODES}
        if mode is not None:
            resolved = resolve_mode(mode)
            if mode not in valid_modes and resolved not in valid_modes:
                return Response({'detail': 'Invalid learner mode.'}, status=status.HTTP_400_BAD_REQUEST)
            return Response(evaluate_mode_learning(request.user, resolved))

        return Response(evaluate_all_modes(request.user))


class PatternIntelligenceView(APIView):
    """
    POST /api/ai/patterns/
    Identifies problem-solving patterns, prerequisites, missing prerequisites,
    and related problems in increasing difficulty.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        problem = None
        problem_id = request.data.get('problem_id')
        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        from .patterns import (
            check_pattern_prerequisites,
            find_related_problems,
            identify_problem_patterns,
        )
        pat = identify_problem_patterns(
            problem,
            statement=str(request.data.get('statement', '') or ''),
            constraints=str(request.data.get('constraints', '') or ''),
            examples=str(request.data.get('examples', '') or ''),
        )
        missing_prereqs = check_pattern_prerequisites(request.user, pat['prerequisites'])
        related = find_related_problems(
            request.user,
            problem=problem,
            pattern_slugs=[p['slug'] for p in pat['patterns']],
        )
        return Response({
            **pat,
            'missing_prerequisites': missing_prereqs,
            'related_problems': related,
        }, status=status.HTTP_200_OK)


class MisconceptionListCreateView(APIView):
    """
    GET  /api/ai/misconceptions/?topic=&pattern=&difficulty=&q=
    POST /api/ai/misconceptions/ (admin/staff only)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .misconceptions import search_misconceptions
        qs = search_misconceptions(
            topic=request.query_params.get('topic', ''),
            pattern=request.query_params.get('pattern', ''),
            difficulty=request.query_params.get('difficulty', ''),
            query=request.query_params.get('q', ''),
        )
        data = [
            {
                'slug': m.slug,
                'title': m.title,
                'topic': m.topic,
                'concept': m.concept,
                'pattern': m.pattern,
                'difficulty': m.difficulty,
                'explanation': m.explanation,
                'underlying_cause': m.underlying_cause,
                'corrective_approach': m.corrective_approach,
                'is_reviewed': m.is_reviewed,
            }
            for m in qs[:50]
        ]
        return Response({'misconceptions': data, 'count': len(data)})

    def post(self, request):
        if not (request.user.is_staff or request.user.is_superuser or getattr(request.user, 'is_admin', False)):
            return Response({'detail': 'Admin permission required.'}, status=status.HTTP_403_FORBIDDEN)

        from .models import MisconceptionEntry
        slug = str(request.data.get('slug', '') or '').strip().lower()
        title = str(request.data.get('title', '') or '').strip()
        topic = str(request.data.get('topic', '') or '').strip()
        concept = str(request.data.get('concept', '') or '').strip()
        explanation = str(request.data.get('explanation', '') or '').strip()
        underlying_cause = str(request.data.get('underlying_cause', '') or '').strip()
        corrective_approach = str(request.data.get('corrective_approach', '') or '').strip()
        if not all([slug, title, topic, concept, explanation, underlying_cause, corrective_approach]):
            return Response({'detail': 'Missing required misconception fields.'}, status=status.HTTP_400_BAD_REQUEST)
        if MisconceptionEntry.objects.filter(slug=slug).exists():
            return Response({'detail': 'Misconception slug already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        m = MisconceptionEntry.objects.create(
            slug=slug,
            title=title,
            topic=topic,
            concept=concept,
            pattern=str(request.data.get('pattern', '') or '').strip(),
            difficulty=str(request.data.get('difficulty', 'easy') or 'easy').lower(),
            keywords=request.data.get('keywords') or [],
            explanation=explanation,
            underlying_cause=underlying_cause,
            corrective_approach=corrective_approach,
        )
        return Response({'slug': m.slug, 'title': m.title}, status=status.HTTP_201_CREATED)


class MyMisconceptionsView(APIView):
    """GET /api/ai/misconceptions/my/?mode=debug"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .learner import resolve_mode
        from .models import LearnerMisconception
        qs = LearnerMisconception.objects.filter(user=request.user).select_related('misconception')
        mode = request.query_params.get('mode')
        if mode:
            qs = qs.filter(mode=resolve_mode(mode))
        return Response({
            'misconceptions': [
                {
                    'mode': lm.mode,
                    'slug': lm.misconception.slug,
                    'title': lm.misconception.title,
                    'status': lm.status,
                    'evidence_count': lm.evidence_count,
                    'confidence': lm.confidence,
                    'remediation_attempts': lm.remediation_attempts,
                    'follow_up_passes': lm.follow_up_passes,
                }
                for lm in qs
            ]
        })


class CodeVerificationView(APIView):
    """
    POST /api/ai/verify-code/
    Executes learner code in the isolated Judge0 sandbox against official/custom
    and optional constraint-generated edge cases, returning structured evidence.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        code = str(request.data.get('code', '') or '')
        language = str(request.data.get('language', 'python') or 'python')
        mode = str(request.data.get('mode', 'debug') or 'debug')
        if not code.strip():
            return Response({'detail': 'code is required.'}, status=status.HTTP_400_BAD_REQUEST)

        problem = None
        problem_id = request.data.get('problem_id')
        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        test_cases = request.data.get('test_cases') or []
        if not isinstance(test_cases, list):
            return Response({'detail': 'test_cases must be a list.'}, status=status.HTTP_400_BAD_REQUEST)

        from .verification import verify_code_against_cases
        report = verify_code_against_cases(
            code=code,
            language=language,
            test_cases=test_cases,
            problem=problem,
            include_generated_edge_cases=bool(request.data.get('include_generated_edge_cases', False)),
            user=request.user,
            mode=mode,
        )
        return Response(report, status=status.HTTP_200_OK)


class ExperimentListCreateView(APIView):
    """
    GET  /api/ai/experiments/
    POST /api/ai/experiments/ (admin/staff only)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import TeachingExperiment
        exps = TeachingExperiment.objects.all()[:50]
        return Response({
            'experiments': [
                {
                    'slug': e.slug,
                    'version': e.version,
                    'title': e.title,
                    'hypothesis': e.hypothesis,
                    'mode': e.mode,
                    'control_strategy': e.control_strategy,
                    'treatment_strategy': e.treatment_strategy,
                    'is_active': e.is_active,
                }
                for e in exps
            ]
        })

    def post(self, request):
        if not (request.user.is_staff or request.user.is_superuser or getattr(request.user, 'is_admin', False)):
            return Response({'detail': 'Admin permission required.'}, status=status.HTTP_403_FORBIDDEN)

        from .models import TeachingExperiment
        from .strategy import TEACHING_STRATEGIES
        slug = str(request.data.get('slug', '') or '').strip().lower()
        title = str(request.data.get('title', '') or '').strip()
        hypothesis = str(request.data.get('hypothesis', '') or '').strip()
        ctrl = str(request.data.get('control_strategy', '') or '').strip()
        trt = str(request.data.get('treatment_strategy', '') or '').strip()
        if not all([slug, title, hypothesis]) or ctrl not in TEACHING_STRATEGIES or trt not in TEACHING_STRATEGIES:
            return Response({'detail': 'Invalid experiment payload or strategy.'}, status=status.HTTP_400_BAD_REQUEST)
        if TeachingExperiment.objects.filter(slug=slug).exists():
            return Response({'detail': 'Experiment slug already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        exp = TeachingExperiment.objects.create(
            slug=slug,
            version=str(request.data.get('version', 'v1') or 'v1'),
            title=title,
            hypothesis=hypothesis,
            mode=str(request.data.get('mode', 'tutor') or 'tutor'),
            target_weakness=str(request.data.get('target_weakness', '') or ''),
            target_difficulty=str(request.data.get('target_difficulty', '') or ''),
            control_strategy=ctrl,
            treatment_strategy=trt,
        )
        return Response({'slug': exp.slug, 'version': exp.version}, status=status.HTTP_201_CREATED)


class ExperimentAnalyzeView(APIView):
    """GET /api/ai/experiments/<slug>/analyze/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, slug):
        from .experiments import analyze_experiment
        from .models import TeachingExperiment
        exp = TeachingExperiment.objects.filter(slug=slug).first()
        if not exp:
            return Response({'detail': 'Experiment not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(analyze_experiment(exp))


class DeliberatePracticeStartView(APIView):
    """POST /api/ai/practice/start/"""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        mode = str(request.data.get('mode', 'tutor') or 'tutor')
        try:
            limit = max(1, min(int(request.data.get('limit', 3)), 10))
        except (TypeError, ValueError):
            limit = 3
        from .practice import generate_deliberate_practice_session
        return Response(
            generate_deliberate_practice_session(request.user, mode=mode, limit=limit),
            status=status.HTTP_200_OK,
        )


class DeliberatePracticeSubmitView(APIView):
    """POST /api/ai/practice/submit/"""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [AIThrottle]

    def post(self, request):
        ser = ActiveLearningSubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        from .practice import submit_deliberate_practice
        try:
            result = submit_deliberate_practice(
                request.user,
                d['attempt_id'],
                d['answer'],
                hints_used=d.get('hints_used', 0),
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except LookupError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        return Response(result, status=status.HTTP_200_OK)


class DeliberatePracticeHistoryView(APIView):
    """GET /api/ai/practice/history/?mode=tutor"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        mode = str(request.query_params.get('mode', 'tutor') or 'tutor')
        from .practice import get_practice_history
        return Response(
            get_practice_history(request.user, mode=mode),
            status=status.HTTP_200_OK,
        )


class UncertaintyCheckView(APIView):
    """POST /api/ai/uncertainty/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        problem = None
        problem_id = request.data.get('problem_id')
        if problem_id:
            try:
                problem = Problem.objects.get(id=problem_id, is_active=True)
            except Problem.DoesNotExist:
                return Response({'detail': 'Problem not found.'}, status=status.HTTP_404_NOT_FOUND)

        from .uncertainty import assess_input_uncertainty
        report = assess_input_uncertainty(
            request.user,
            str(request.data.get('mode', 'tutor') or 'tutor'),
            message=str(request.data.get('message', '') or ''),
            code=str(request.data.get('code', '') or ''),
            error_output=str(request.data.get('error_output', '') or ''),
            problem=problem,
        )
        return Response(report, status=status.HTTP_200_OK)


class ExperimentListCreateView(APIView):
    """
    GET  /api/ai/experiments/
    POST /api/ai/experiments/ (admin/staff only)
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import TeachingExperiment
        exps = TeachingExperiment.objects.all()[:50]
        return Response({
            'experiments': [
                {
                    'slug': e.slug,
                    'version': e.version,
                    'title': e.title,
                    'hypothesis': e.hypothesis,
                    'mode': e.mode,
                    'control_strategy': e.control_strategy,
                    'treatment_strategy': e.treatment_strategy,
                    'is_active': e.is_active,
                }
                for e in exps
            ]
        })

    def post(self, request):
        if not (request.user.is_staff or request.user.is_superuser or getattr(request.user, 'is_admin', False)):
            return Response({'detail': 'Admin permission required.'}, status=status.HTTP_403_FORBIDDEN)

        from .models import TeachingExperiment
        from .strategy import TEACHING_STRATEGIES
        slug = str(request.data.get('slug', '') or '').strip().lower()
        title = str(request.data.get('title', '') or '').strip()
        hypothesis = str(request.data.get('hypothesis', '') or '').strip()
        ctrl = str(request.data.get('control_strategy', '') or '').strip()
        trt = str(request.data.get('treatment_strategy', '') or '').strip()
        if not all([slug, title, hypothesis]) or ctrl not in TEACHING_STRATEGIES or trt not in TEACHING_STRATEGIES:
            return Response({'detail': 'Invalid experiment payload or strategy.'}, status=status.HTTP_400_BAD_REQUEST)
        if TeachingExperiment.objects.filter(slug=slug).exists():
            return Response({'detail': 'Experiment slug already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        exp = TeachingExperiment.objects.create(
            slug=slug,
            version=str(request.data.get('version', 'v1') or 'v1'),
            title=title,
            hypothesis=hypothesis,
            mode=str(request.data.get('mode', 'tutor') or 'tutor'),
            target_weakness=str(request.data.get('target_weakness', '') or ''),
            target_difficulty=str(request.data.get('target_difficulty', '') or ''),
            control_strategy=ctrl,
            treatment_strategy=trt,
        )
        return Response({'slug': exp.slug, 'version': exp.version}, status=status.HTTP_201_CREATED)


class ExperimentAnalyzeView(APIView):
    """GET /api/ai/experiments/<slug>/analyze/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, slug):
        from .experiments import analyze_experiment
        from .models import TeachingExperiment
        exp = TeachingExperiment.objects.filter(slug=slug).first()
        if not exp:
            return Response({'detail': 'Experiment not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(analyze_experiment(exp))
