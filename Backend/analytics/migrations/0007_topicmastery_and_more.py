from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('analytics', '0006_verifiedproblem_ana_vp_user_isplan_idx'),
    ]

    operations = [
        migrations.CreateModel(
            name='TopicMastery',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('topic_slug', models.CharField(max_length=100)),
                ('topic_name', models.CharField(max_length=100)),
                ('solved_count', models.PositiveIntegerField(default=0)),
                ('attempt_count', models.PositiveIntegerField(default=0)),
                ('failed_count', models.PositiveIntegerField(default=0)),
                ('recent_fail_streak', models.PositiveIntegerField(default=0)),
                ('mastery_score', models.FloatField(default=0.0)),
                ('recommended_difficulty', models.CharField(choices=[('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')], default='easy', max_length=10)),
                ('interval_days', models.PositiveIntegerField(default=1)),
                ('next_review_at', models.DateTimeField(blank=True, null=True)),
                ('last_practiced_at', models.DateTimeField(blank=True, null=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='topic_masteries', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['mastery_score', '-failed_count'],
                'unique_together': {('user', 'topic_slug')},
            },
        ),
        migrations.AddIndex(
            model_name='topicmastery',
            index=models.Index(fields=['user', 'next_review_at'], name='ana_tm_user_review_idx'),
        ),
        migrations.AddIndex(
            model_name='topicmastery',
            index=models.Index(fields=['user', 'mastery_score'], name='ana_tm_user_mastery_idx'),
        ),
    ]
