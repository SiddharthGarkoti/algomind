from rest_framework import serializers
from .models import AIRequest


class AIRequestSerializer(serializers.Serializer):
    problem_id   = serializers.IntegerField(required=False, allow_null=True)
    message      = serializers.CharField(max_length=3000)
    code         = serializers.CharField(max_length=8000, required=False, allow_blank=True, default='')
    language     = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')
    error_output = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')


class AIResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model  = AIRequest
        fields = ['id', 'request_type', 'user_input', 'ai_response', 'created_at']


class DiagnoseRequestSerializer(serializers.Serializer):
    mode         = serializers.ChoiceField(
        choices=['tutor', 'hint', 'debug', 'analysis', 'explain', 'coach', 'mock_interview'],
        default='debug',
    )
    problem_id   = serializers.IntegerField(required=False, allow_null=True)
    message      = serializers.CharField(max_length=3000, required=False, allow_blank=True, default='')
    code         = serializers.CharField(max_length=8000, required=False, allow_blank=True, default='')
    error_output = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')
    use_llm      = serializers.BooleanField(required=False, default=False)


class ActiveLearningStartSerializer(serializers.Serializer):
    mode               = serializers.ChoiceField(
        choices=['tutor', 'hint', 'debug', 'analysis', 'explain', 'coach', 'mock_interview'],
        default='tutor',
    )
    topic_slug         = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    diagnosis_category = serializers.CharField(max_length=40, required=False, allow_blank=True, default='')
    difficulty         = serializers.ChoiceField(
        choices=['easy', 'medium', 'hard'], required=False, allow_null=True, default=None
    )


class ActiveLearningSubmitSerializer(serializers.Serializer):
    attempt_id = serializers.IntegerField()
    answer     = serializers.CharField(max_length=4000, allow_blank=True)
    hints_used = serializers.IntegerField(min_value=0, max_value=20, required=False, default=0)
