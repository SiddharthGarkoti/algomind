from rest_framework import serializers
from .models import Tag, Problem, Submission


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Tag
        fields = ['id', 'name']


class ProblemListSerializer(serializers.ModelSerializer):
    tags = TagSerializer(many=True, read_only=True)

    class Meta:
        model  = Problem
        fields = ['id', 'title', 'slug', 'difficulty', 'tags', 'created_at']


class ProblemDetailSerializer(serializers.ModelSerializer):
    tags = TagSerializer(many=True, read_only=True)

    class Meta:
        model  = Problem
        fields = ['id', 'title', 'slug', 'description', 'difficulty',
                  'tags', 'examples', 'constraints', 'created_at']


class SubmissionSerializer(serializers.ModelSerializer):
    username      = serializers.CharField(source='user.username',    read_only=True)
    problem_title = serializers.CharField(source='problem.title',    read_only=True)
    problem_slug  = serializers.CharField(source='problem.slug',     read_only=True)

    class Meta:
        model  = Submission
        fields = ['id', 'user', 'username', 'problem', 'problem_title',
                  'problem_slug', 'code', 'language', 'status', 'notes', 'created_at']
        read_only_fields = ['id', 'user', 'created_at']


class SubmissionCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Submission
        fields = ['problem', 'code', 'language', 'status', 'notes']

    def validate_problem(self, value):
        if not value.is_active:
            raise serializers.ValidationError('This problem is no longer active.')
        return value


class CodeExecutionSerializer(serializers.Serializer):
    code = serializers.CharField()
    stdin = serializers.CharField(required=False, allow_blank=True, default='')
    language = serializers.CharField(required=False, allow_blank=True, default='python')
    schema = serializers.CharField(required=False, allow_blank=True, default='')
    code_mode = serializers.ChoiceField(choices=['leetcode', 'standard'], required=False, default='leetcode')
    problem_slug = serializers.CharField(required=False, allow_blank=True, default='')
    use_full_suite = serializers.BooleanField(required=False, default=False)
    test_cases = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        allow_empty=True,
        default=list,
    )
