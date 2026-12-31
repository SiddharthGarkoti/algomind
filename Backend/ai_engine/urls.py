from django.urls import path
from .views import (
    HintView, ExplainView, DebugView, GeneratePlanView, TTSView, STTView,
    LearnerProfileView, DiagnoseView, StrategyView,
    ActiveLearningStartView, ActiveLearningSubmitView,
    LearningEvaluationView, PatternIntelligenceView,
    MisconceptionListCreateView, MyMisconceptionsView,
    CodeVerificationView,
    DeliberatePracticeStartView, DeliberatePracticeSubmitView, DeliberatePracticeHistoryView,
)

urlpatterns = [
    path('hint/',          HintView.as_view(),         name='ai_hint'),
    path('explain/',       ExplainView.as_view(),       name='ai_explain'),
    path('debug/',         DebugView.as_view(),         name='ai_debug'),
    path('generate-plan/', GeneratePlanView.as_view(),  name='ai_generate_plan'),
    path('tts/',                         TTSView.as_view(),            name='ai_tts'),
    path('stt/',                         STTView.as_view(),            name='ai_stt'),
    path('learner-profiles/',            LearnerProfileView.as_view(), name='ai_learner_profiles'),
    path('learner-profiles/<str:mode>/', LearnerProfileView.as_view(), name='ai_learner_profile_mode'),
    path('diagnose/',                    DiagnoseView.as_view(),       name='ai_diagnose'),
    path('strategy/',                    StrategyView.as_view(),            name='ai_strategy'),
    path('active-learning/start/',       ActiveLearningStartView.as_view(), name='ai_active_start'),
    path('active-learning/submit/',      ActiveLearningSubmitView.as_view(), name='ai_active_submit'),
    path('evaluate/',                    LearningEvaluationView.as_view(),   name='ai_evaluate_all'),
    path('evaluate/<str:mode>/',         LearningEvaluationView.as_view(),   name='ai_evaluate_mode'),
    path('patterns/',                    PatternIntelligenceView.as_view(),    name='ai_patterns'),
    path('misconceptions/',              MisconceptionListCreateView.as_view(), name='ai_misconceptions'),
    path('misconceptions/my/',           MyMisconceptionsView.as_view(),        name='ai_my_misconceptions'),
    path('verify-code/',                 CodeVerificationView.as_view(),        name='ai_verify_code'),
    path('practice/start/',              DeliberatePracticeStartView.as_view(), name='ai_practice_start'),
    path('practice/submit/',             DeliberatePracticeSubmitView.as_view(), name='ai_practice_submit'),
    path('practice/history/',            DeliberatePracticeHistoryView.as_view(), name='ai_practice_history'),
]
