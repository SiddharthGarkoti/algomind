from django.db import migrations


def clear_all_posts(apps, schema_editor):
    CommunityPost = apps.get_model('community', 'CommunityPost')
    CommunityPost.objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('community', '0004_postcomment'),
    ]

    operations = [
        migrations.RunPython(clear_all_posts, migrations.RunPython.noop),
    ]
