from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse
from django.views.static import serve


def health_check(request):
    cache_ok = False
    cache_backend = cache.__class__.__name__
    try:
        from django.conf import settings as s
        backend_path = s.CACHES.get('default', {}).get('BACKEND', '')
        cache_backend = backend_path.rsplit('.', 1)[-1] or cache_backend
        cache.set('health:ping', '1', timeout=15)
        cache_ok = cache.get('health:ping') == '1'
    except Exception:
        cache_ok = False

    return JsonResponse({
        'status': 'ok' if cache_ok else 'degraded',
        'cache_backend': cache_backend,
        'cache_ok': cache_ok,
    })


urlpatterns = [
    path('admin/',           admin.site.urls),
    path('api/health/',      health_check),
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
