from django.urls import path
from .views import (
    ConnectPlatformView,
    DashboardView,
    ValidateHandleView,
    WeakAreasView,
    RefreshPlatformView,
    RecentSubmissionsView,
    PreviewStatsView,
    VerifySolvedView,
    SolvedSlugsView,
    SyncPlatformsView,
    RecordSolvedBatchView,
    AdaptiveRecommendationsView,
    JobStatusView,
)

urlpatterns = [
    path('connect/',                        ConnectPlatformView.as_view(),    name='connect_platform'),
    path('dashboard/',                      DashboardView.as_view(),          name='analytics_dashboard'),
    path('sync/',                           SyncPlatformsView.as_view(),      name='sync_platforms'),
    path('weak-areas/',                     WeakAreasView.as_view(),          name='weak_areas'),
    path('recent-submissions/',             RecentSubmissionsView.as_view(),  name='recent_submissions'),
    path('refresh/<str:platform>/',         RefreshPlatformView.as_view(),    name='refresh_platform'),
    path('validate/<str:platform>/<str:handle>/', ValidateHandleView.as_view(), name='validate_handle'),
    path('preview/<str:platform>/<str:handle>/', PreviewStatsView.as_view(),  name='preview_stats'),
    path('verify-solved/',                  VerifySolvedView.as_view(),       name='verify_solved'),
    path('solved-slugs/',                   SolvedSlugsView.as_view(),        name='solved_slugs'),
    path('record-solved-batch/',            RecordSolvedBatchView.as_view(),  name='record_solved_batch'),
    path('recommendations/',                AdaptiveRecommendationsView.as_view(), name='adaptive_recommendations'),
    path('jobs/<int:pk>/',                  JobStatusView.as_view(),               name='job_status'),
]
