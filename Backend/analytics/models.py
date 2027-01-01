from django.db import models
from django.conf import settings


PLATFORMS = [
    ('leetcode',   'LeetCode'),
    ('codeforces', 'Codeforces'),
    ('codechef',   'CodeChef'),
    ('hackerrank', 'HackerRank'),
]


class PlatformProfile(models.Model):
    user          = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='platform_profiles')
    platform_name = models.CharField(max_length=20, choices=PLATFORMS)
    handle        = models.CharField(max_length=100)
    connected_at  = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['user', 'platform_name']
        indexes = [
            models.Index(fields=['user', 'platform_name'], name='ana_pp_user_plat_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.platform_name} | {self.handle}"


class PlatformStats(models.Model):
    profile         = models.OneToOneField(PlatformProfile, on_delete=models.CASCADE, related_name='stats')
    rating          = models.IntegerField(default=0)
    streak          = models.PositiveIntegerField(default=0)
    max_streak      = models.PositiveIntegerField(default=0)
    problems_solved = models.PositiveIntegerField(default=0)
    contests        = models.PositiveIntegerField(default=0)
    easy_solved     = models.PositiveIntegerField(default=0)
    medium_solved   = models.PositiveIntegerField(default=0)
    hard_solved     = models.PositiveIntegerField(default=0)
    last_updated    = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.profile} stats"


class TopicStats(models.Model):
    """Per-topic solved counts fetched from the platform (e.g. LeetCode tag stats)."""
    profile         = models.ForeignKey(PlatformProfile, on_delete=models.CASCADE, related_name='topic_stats')
    topic_name      = models.CharField(max_length=100)
    topic_slug      = models.CharField(max_length=100)
    problems_solved = models.PositiveIntegerField(default=0)
    last_updated    = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['profile', 'topic_slug']
        ordering        = ['-problems_solved']
        indexes = [
            models.Index(fields=['profile', 'topic_slug'], name='ana_ts_prof_slug_idx'),
        ]

    def __str__(self):
        return f"{self.profile.platform_name} | {self.topic_name}: {self.problems_solved}"


class VerifiedProblem(models.Model):
    user       = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='verified_problems')
    platform   = models.CharField(max_length=20)
    slug       = models.CharField(max_length=150)
    is_plan    = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['user', 'platform', 'slug']
        indexes = [
            models.Index(fields=['user', 'is_plan'], name='ana_vp_user_isplan_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.platform}:{self.slug}"


class CompletedPlan(models.Model):
    user       = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='completed_plans')
    topic_id   = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['user', 'topic_id']

    def __str__(self):
        return f"{self.user.username} | {self.topic_id}"


class TopicMastery(models.Model):
    DIFFICULTY_CHOICES = [('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')]

    user                   = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='topic_masteries')
    topic_slug             = models.CharField(max_length=100)
    topic_name             = models.CharField(max_length=100)
    solved_count           = models.PositiveIntegerField(default=0)
    attempt_count          = models.PositiveIntegerField(default=0)
    failed_count           = models.PositiveIntegerField(default=0)
    recent_fail_streak     = models.PositiveIntegerField(default=0)
    mastery_score          = models.FloatField(default=0.0)
    recommended_difficulty = models.CharField(max_length=10, choices=DIFFICULTY_CHOICES, default='easy')
    interval_days          = models.PositiveIntegerField(default=1)
    next_review_at         = models.DateTimeField(null=True, blank=True)
    last_practiced_at      = models.DateTimeField(null=True, blank=True)
    updated_at             = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['user', 'topic_slug']
        ordering = ['mastery_score', '-failed_count']
        indexes = [
            models.Index(fields=['user', 'next_review_at'], name='ana_tm_user_review_idx'),
            models.Index(fields=['user', 'mastery_score'], name='ana_tm_user_mastery_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.topic_name} ({self.mastery_score:.2f})"


class BackgroundJob(models.Model):
    STATUS_CHOICES = [
        ('pending',   'Pending'),
        ('running',   'Running'),
        ('completed', 'Completed'),
        ('failed',    'Failed'),
    ]

    job_type        = models.CharField(max_length=50)
    user            = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        null=True, blank=True, related_name='background_jobs'
    )
    idempotency_key = models.CharField(max_length=120, unique=True)
    status          = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    attempts        = models.PositiveIntegerField(default=0)
    max_attempts    = models.PositiveIntegerField(default=3)
    payload         = models.JSONField(default=dict, blank=True)
    result          = models.JSONField(default=dict, blank=True)
    last_error      = models.TextField(blank=True, default='')
    locked_until    = models.DateTimeField(null=True, blank=True)
    created_at      = models.DateTimeField(auto_now_add=True)
    started_at      = models.DateTimeField(null=True, blank=True)
    completed_at    = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'locked_until'], name='ana_job_status_lock_idx'),
            models.Index(fields=['user', '-created_at'], name='ana_job_user_created_idx'),
        ]

    def __str__(self):
        return f"{self.job_type} [{self.status}] ({self.idempotency_key})"
