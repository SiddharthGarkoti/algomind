from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse
from django.views.static import serve


def _probe_dependencies():
    db_ok = False
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
        db_ok = True
    except Exception:
        db_ok = False

    cache_ok = False
    cache_backend = cache.__class__.__name__
    try:
        backend_path = settings.CACHES.get('default', {}).get('BACKEND', '')
        cache_backend = backend_path.rsplit('.', 1)[-1] or cache_backend
        cache.set('health:ping', '1', timeout=15)
        cache_ok = cache.get('health:ping') == '1'
    except Exception:
        cache_ok = False

    return db_ok, cache_ok, cache_backend


def health_check(request):
    db_ok, cache_ok, cache_backend = _probe_dependencies()
    all_ok = db_ok and cache_ok
    return JsonResponse({
        'status': 'ok' if all_ok else 'degraded',
        'environment': getattr(settings, 'ENVIRONMENT', 'development'),
        'db_ok': db_ok,
        'cache_backend': cache_backend,
        'cache_ok': cache_ok,
    })


def readiness_check(request):
    db_ok, cache_ok, cache_backend = _probe_dependencies()
    http_status = 200 if db_ok else 503
    return JsonResponse({
        'ready': db_ok,
        'db_ok': db_ok,
        'cache_backend': cache_backend,
        'cache_ok': cache_ok,
    }, status=http_status)


urlpatterns = [
    path('admin/',           admin.site.urls),
    path('api/health/',      health_check),
    path('api/ready/',       readiness_check),
    path('api/auth/',        include('users.urls')),
    path('api/dsa/',         include('dsa.urls')),
    path('api/ai/',          include('ai_engine.urls')),
    path('api/analytics/',   include('analytics.urls')),
    path('api/friends/',     include('friends.urls')),
    path('api/community/',   include('community.urls')),
    path('api/chat/',        include('chat.urls')),
    path('api/challenges/',  include('challenges.urls')),
    re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
]
