from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('analytics', '0005_add_indexes'),
    ]

    operations = [
        migrations.AddIndex(
            model_name='verifiedproblem',
            index=models.Index(fields=['user', 'is_plan'], name='ana_vp_user_isplan_idx'),
        ),
    ]
