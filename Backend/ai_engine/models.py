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
