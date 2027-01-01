from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('analytics', '0008_backgroundjob'),
    ]

    operations = [
        migrations.RenameIndex(
            model_name='platformprofile',
            new_name='ana_pp_user_plat_idx',
            old_name='analytics_platformprofile_user_platform_idx',
        ),
        migrations.RenameIndex(
            model_name='topicstats',
            new_name='ana_ts_prof_slug_idx',
            old_name='analytics_topicstats_profile_slug_idx',
        ),
    ]
