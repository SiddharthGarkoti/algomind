from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.views.static import serve

urlpatterns = [
    path('admin/',           admin.site.urls),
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
