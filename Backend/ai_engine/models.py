from django.db import models
from django.conf import settings


class AIRequest(models.Model):
    REQUEST_TYPES = [
        ('hint',    'Hint'),
        ('explain', 'Explain'),
        ('debug',   'Debug'),
    ]
    STATUS_CHOICES = [
        ('success',     'Success'),
        ('fallback',    'Fallback'),
        ('placeholder', 'Placeholder'),
        ('error',       'Error'),
    ]
    user              = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_requests')
    problem           = models.ForeignKey('dsa.Problem', on_delete=models.SET_NULL, null=True, blank=True)
    request_type      = models.CharField(max_length=10, choices=REQUEST_TYPES)
    user_input        = models.TextField()
    ai_response       = models.TextField()
    provider          = models.CharField(max_length=30, blank=True, default='')
    model_name        = models.CharField(max_length=64, blank=True, default='')
    prompt_tokens     = models.PositiveIntegerField(default=0)
    completion_tokens = models.PositiveIntegerField(default=0)
    latency_ms        = models.PositiveIntegerField(default=0)
    status            = models.CharField(max_length=20, choices=STATUS_CHOICES, default='success')
    created_at        = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', '-created_at'], name='ai_req_user_created_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.request_type} | {self.created_at:%Y-%m-%d}"


LEARNER_MODES = [
    ('tutor',          'Tutor'),
    ('debug',          'Debug'),
    ('analysis',       'Analysis'),
    ('coach',          'Coach'),
    ('mock_interview', 'Mock Interview'),
]

EVIDENCE_TYPES = [
    ('verified_submission', 'Verified Submission'),
    ('verified_assessment', 'Verified Assessment'),
    ('interaction',         'Interaction'),
    ('ai_inferred',         'AI Inferred'),
]


class LearnerModeProfile(models.Model):
    """
    Mode-isolated learner profile for MILO (Tutor, Debug, Analysis, Coach, Mock Interview).
    Tracks mode-specific skills, knowledge gaps, recurring mistakes, demonstrated abilities,
    and progress with confidence separation between verified evidence and AI assumptions.
    """
    user                   = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='milo_mode_profiles'
    )
    mode                   = models.CharField(max_length=20, choices=LEARNER_MODES)
    skills                 = models.JSONField(default=dict, blank=True)       # {topic_slug: {score, verified_count, inferred_count}}
    knowledge_gaps         = models.JSONField(default=list, blank=True)       # list of {name, evidence_type, confidence, count}
    recurring_mistakes     = models.JSONField(default=list, blank=True)       # list of {name, count, last_seen}
    demonstrated_abilities = models.JSONField(default=list, blank=True)       # list of {name, count, confidence}
    progress_score         = models.FloatField(default=0.0)                   # [0.0, 1.0]
    confidence             = models.FloatField(default=0.0)                   # [0.0, 1.0] aggregate profile confidence
    verified_obs_count     = models.PositiveIntegerField(default=0)
    inferred_obs_count     = models.PositiveIntegerField(default=0)
    interaction_count      = models.PositiveIntegerField(default=0)
    updated_at             = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['user', 'mode']
        indexes = [
            models.Index(fields=['user', 'mode'], name='ai_lmp_user_mode_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.mode} (progress={self.progress_score:.2f})"


class LearnerObservation(models.Model):
    """
    Immutable historical log of learning observations feeding a LearnerModeProfile.
    Enforces idempotency via idempotency_key to prevent duplicate or conflicting updates.
    """
    profile         = models.ForeignKey(
        LearnerModeProfile, on_delete=models.CASCADE, related_name='observations'
    )
    user            = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='learner_observations'
    )
    mode            = models.CharField(max_length=20, choices=LEARNER_MODES)
    evidence_type   = models.CharField(max_length=24, choices=EVIDENCE_TYPES)
    idempotency_key = models.CharField(max_length=120, unique=True, null=True, blank=True)
    topic_slug      = models.CharField(max_length=100, blank=True, default='')
    signal_kind     = models.CharField(max_length=30, blank=True, default='interaction')
    signal_label    = models.CharField(max_length=150, blank=True, default='')
    confidence      = models.FloatField(default=0.5)
    progress_delta  = models.FloatField(default=0.0)
    metadata        = models.JSONField(default=dict, blank=True)
    created_at      = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['profile', '-created_at'], name='ai_lobs_prof_created_idx'),
            models.Index(fields=['user', 'mode', '-created_at'], name='ai_lobs_user_mode_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.mode} | {self.evidence_type}: {self.signal_label}"


EXERCISE_TYPES = [
    ('interactive_question', 'Interactive Question'),
    ('code_tracing',         'Code Tracing'),
    ('modified_problem',     'Modified Problem'),
    ('independent_exercise', 'Independent Exercise'),
]


class ActiveLearningSession(models.Model):
    STATUS_CHOICES = [('active', 'Active'), ('completed', 'Completed')]
    DIFFICULTY_CHOICES = [('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')]

    user                = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='active_learning_sessions'
    )
    mode                = models.CharField(max_length=20, choices=LEARNER_MODES, default='tutor')
    topic_slug          = models.CharField(max_length=100, blank=True, default='')
    diagnosis_category  = models.CharField(max_length=40, blank=True, default='')
    current_difficulty  = models.CharField(max_length=10, choices=DIFFICULTY_CHOICES, default='easy')
    status              = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    exercises_completed = models.PositiveIntegerField(default=0)
    independent_passes  = models.PositiveIntegerField(default=0)
    assisted_passes     = models.PositiveIntegerField(default=0)
    created_at          = models.DateTimeField(auto_now_add=True)
    updated_at          = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        indexes = [
            models.Index(fields=['user', 'mode', 'status'], name='ai_als_user_mode_stat_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.mode} | {self.topic_slug or 'general'} ({self.current_difficulty})"


class ActiveExerciseAttempt(models.Model):
    session             = models.ForeignKey(
        ActiveLearningSession, on_delete=models.CASCADE, related_name='attempts'
    )
    user                = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='active_exercise_attempts'
    )
    problem             = models.ForeignKey(
        'dsa.Problem', on_delete=models.SET_NULL, null=True, blank=True
    )
    exercise_type       = models.CharField(max_length=24, choices=EXERCISE_TYPES)
    difficulty          = models.CharField(max_length=10, default='easy')
    prompt              = models.TextField()
    expected_key_points = models.JSONField(default=list, blank=True)
    user_answer         = models.TextField(blank=True, default='')
    hints_used          = models.PositiveIntegerField(default=0)
    attempts_count      = models.PositiveIntegerField(default=0)
    is_correct          = models.BooleanField(null=True, blank=True)
    is_independent      = models.BooleanField(default=False)
    reasoning_score     = models.FloatField(default=0.0)
    feedback            = models.TextField(blank=True, default='')
    created_at          = models.DateTimeField(auto_now_add=True)
    completed_at        = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['session', '-created_at'], name='ai_aea_sess_created_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.exercise_type} ({self.difficulty})"


class MisconceptionEntry(models.Model):
    DIFFICULTY_CHOICES = [('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')]

    slug                = models.SlugField(max_length=100, unique=True)
    title               = models.CharField(max_length=180)
    topic               = models.CharField(max_length=80)
    concept             = models.CharField(max_length=100)
    pattern             = models.CharField(max_length=80, blank=True, default='')
    difficulty          = models.CharField(max_length=10, choices=DIFFICULTY_CHOICES, default='easy')
    keywords            = models.JSONField(default=list, blank=True)
    explanation         = models.TextField()
    underlying_cause    = models.TextField()
    corrective_approach = models.TextField()
    is_reviewed         = models.BooleanField(default=True)
    is_active           = models.BooleanField(default=True)
    created_at          = models.DateTimeField(auto_now_add=True)
    updated_at          = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['topic', 'difficulty', 'slug']
        indexes = [
            models.Index(fields=['topic', 'pattern', 'difficulty'], name='ai_misc_tpd_idx'),
        ]

    def __str__(self):
        return f"{self.slug} ({self.topic})"


class LearnerMisconception(models.Model):
    STATUS_CHOICES = [
        ('active',     'Active'),
        ('remediated', 'Remediated'),
        ('resolved',   'Resolved'),
    ]

    user                 = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='learner_misconceptions'
    )
    mode                 = models.CharField(max_length=20, choices=LEARNER_MODES)
    misconception        = models.ForeignKey(
        MisconceptionEntry, on_delete=models.CASCADE, related_name='learner_instances'
    )
    status               = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    evidence_count       = models.PositiveIntegerField(default=1)
    confidence           = models.FloatField(default=0.7)
    remediation_attempts = models.PositiveIntegerField(default=0)
    follow_up_passes     = models.PositiveIntegerField(default=0)
    first_seen_at        = models.DateTimeField(auto_now_add=True)
    last_seen_at         = models.DateTimeField(auto_now=True)
    resolved_at          = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ['user', 'mode', 'misconception']
        ordering = ['-last_seen_at']
        indexes = [
            models.Index(fields=['user', 'mode', 'status'], name='ai_lmisc_user_mode_stat_idx'),
        ]

    def __str__(self):
        return f"{self.user.username} | {self.mode} | {self.misconception.slug} [{self.status}]"


class TeachingExperiment(models.Model):
    slug               = models.SlugField(max_length=100, unique=True)
    version            = models.CharField(max_length=20, default='v1')
    title              = models.CharField(max_length=180)
    hypothesis         = models.TextField()
    mode               = models.CharField(max_length=20, choices=LEARNER_MODES, default='tutor')
    target_weakness    = models.CharField(max_length=80, blank=True, default='')
    target_difficulty  = models.CharField(max_length=10, blank=True, default='')
    control_strategy   = models.CharField(max_length=40)
    treatment_strategy = models.CharField(max_length=40)
    success_metric     = models.CharField(max_length=60, default='independent_pass_rate')
    is_active          = models.BooleanField(default=True)
    created_at         = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.slug}@{self.version} ({self.mode})"


class ExperimentExposure(models.Model):
    VARIANT_CHOICES = [('control', 'Control'), ('treatment', 'Treatment')]

    experiment        = models.ForeignKey(TeachingExperiment, on_delete=models.CASCADE, related_name='exposures')
    user              = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='experiment_exposures')
    mode              = models.CharField(max_length=20, choices=LEARNER_MODES)
    variant           = models.CharField(max_length=16, choices=VARIANT_CHOICES)
    strategy_assigned = models.CharField(max_length=40)
    difficulty        = models.CharField(max_length=10, default='easy')
    weakness_category = models.CharField(max_length=40, blank=True, default='')
    baseline_score    = models.FloatField(default=0.0)
    assigned_at       = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['experiment', 'user', 'mode']
        indexes = [
            models.Index(fields=['experiment', 'variant'], name='ai_exp_var_idx'),
        ]


class ExperimentOutcome(models.Model):
    exposure               = models.ForeignKey(ExperimentExposure, on_delete=models.CASCADE, related_name='outcomes')
    user                   = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='experiment_outcomes')
    mode                   = models.CharField(max_length=20, choices=LEARNER_MODES)
    passed_independently   = models.BooleanField(default=False)
    retention_passed       = models.BooleanField(null=True, blank=True)
    unseen_transfer_passed = models.BooleanField(null=True, blank=True)
    reasoning_score        = models.FloatField(default=0.0)
    hints_used             = models.PositiveIntegerField(default=0)
    difficulty             = models.CharField(max_length=10, default='easy')
    idempotency_key        = models.CharField(max_length=120, unique=True, null=True, blank=True)
    recorded_at            = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-recorded_at']
        indexes = [
            models.Index(fields=['exposure', '-recorded_at'], name='ai_exp_out_idx'),
        ]
