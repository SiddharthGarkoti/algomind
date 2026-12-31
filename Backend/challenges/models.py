import random
import string
from django.db import models
from django.conf import settings
from django.utils import timezone


def _gen_code():
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))


class Party(models.Model):
    STATUS = [('waiting', 'Waiting'), ('active', 'Active'), ('finished', 'Finished')]
    Q_MODE = [('manual', 'Manual'), ('shuffle', 'AI Shuffle')]

    code             = models.CharField(max_length=8, unique=True, default=_gen_code)
    host             = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='hosted_parties')
    name             = models.CharField(max_length=100, default='Code Party')
    status           = models.CharField(max_length=20, choices=STATUS, default='waiting')
    question_mode    = models.CharField(max_length=20, choices=Q_MODE, default='shuffle')
    duration_minutes = models.IntegerField(default=60)
    max_questions    = models.IntegerField(default=4)
    # Ranked party settings
    is_ranked        = models.BooleanField(default=False)   # ranked = extension enforcement on
    max_strikes      = models.IntegerField(default=3)       # host-configurable (1-5)
    host_spectator   = models.BooleanField(default=False)   # host watches, doesn't compete

    # 1v1 Versus mode fields
    match_type       = models.CharField(max_length=20, default='standard') # 'standard' | 'versus'
    versus_mode      = models.CharField(max_length=20, default='competitive') # 'competitive' | 'casual'
    versus_topic     = models.CharField(max_length=100, blank=True, default='')
    versus_selection = models.CharField(max_length=20, default='topic') # 'topic' | 'balanced'
    versus_q_data    = models.JSONField(default=dict, blank=True)
    created_at       = models.DateTimeField(auto_now_add=True)
    started_at       = models.DateTimeField(null=True, blank=True)
    ends_at          = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name_plural = 'parties'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'ends_at'], name='chal_party_status_ends_idx'),
        ]

    def __str__(self):
        return f'Party {self.code} ({self.status})'

    @property
    def time_remaining_seconds(self):
        if self.status == 'active' and self.ends_at:
            delta = self.ends_at - timezone.now()
            return max(0, int(delta.total_seconds()))
        return 0

    @property
    def is_expired(self):
        return self.status == 'active' and self.ends_at and timezone.now() > self.ends_at


class PartyMember(models.Model):
    party        = models.ForeignKey(Party, on_delete=models.CASCADE, related_name='members')
    user         = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='party_memberships')
    joined_at    = models.DateTimeField(auto_now_add=True)
    finished_at  = models.DateTimeField(null=True, blank=True)
    rank         = models.IntegerField(null=True, blank=True)
    strikes      = models.IntegerField(default=0)       # fair-play violation count
    is_spectator = models.BooleanField(default=False)   # spectating host or future watchers
    is_disqualified        = models.BooleanField(default=False)
    disqualified_reason    = models.CharField(max_length=255, blank=True, default='')
    current_question_slug  = models.CharField(max_length=300, blank=True, default='')
    current_question_title = models.CharField(max_length=300, blank=True, default='')
    hint_fouls_seconds     = models.IntegerField(default=0)
    hints_used             = models.IntegerField(default=0)
    gave_up                = models.BooleanField(default=False)

    class Meta:
        unique_together = [['party', 'user']]
        ordering = ['joined_at']
        indexes = [
            models.Index(fields=['party', 'is_spectator'], name='chal_member_party_spec_idx'),
            models.Index(fields=['party', 'finished_at'], name='chal_member_party_fin_idx'),
        ]

    def __str__(self):
        return f'{self.user.username} in {self.party.code}'

    @property
    def completed_count(self):
        # Iterate prefetched completions when available to avoid N+1 COUNT(*) queries
        return sum(1 for c in self.completions.all() if c.verified)


class PartyStrikeLog(models.Model):
    party         = models.ForeignKey(Party, on_delete=models.CASCADE, related_name='strike_logs')
    member        = models.ForeignKey(PartyMember, on_delete=models.CASCADE, related_name='strike_logs')
    strike_number = models.IntegerField(default=1)
    reason        = models.CharField(max_length=255)
    created_at    = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.member.user.username} - strike #{self.strike_number}: {self.reason}'


class PartyQuestion(models.Model):
    PLATFORMS    = [('leetcode', 'LeetCode'), ('codeforces', 'Codeforces')]
    DIFFICULTIES = [('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')]

    party      = models.ForeignKey(Party, on_delete=models.CASCADE, related_name='questions')
    title      = models.CharField(max_length=300)
    platform   = models.CharField(max_length=20, choices=PLATFORMS, default='leetcode')
    url        = models.URLField()
    slug       = models.CharField(max_length=300)   # LC titleSlug or CF "contestId-index"
    difficulty = models.CharField(max_length=10, choices=DIFFICULTIES, default='medium')
    order      = models.IntegerField(default=0)

    class Meta:
        ordering = ['order']

    def __str__(self):
        return f'{self.title} ({self.party.code})'


class QuestionCompletion(models.Model):
    member       = models.ForeignKey(PartyMember, on_delete=models.CASCADE, related_name='completions')
    question     = models.ForeignKey(PartyQuestion, on_delete=models.CASCADE, related_name='completions')
    completed_at = models.DateTimeField(auto_now_add=True)
    verified     = models.BooleanField(default=True)

    class Meta:
        unique_together = [['member', 'question']]
