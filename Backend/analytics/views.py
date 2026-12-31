import threading
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PlatformProfile, PlatformStats, TopicStats
from .serializers import ConnectPlatformSerializer, PlatformProfileSerializer
from .fetcher import fetch_stats, validate_handle, RECENT_FETCHERS


class PreviewStatsView(APIView):
    """
    GET /api/analytics/preview/<platform>/<handle>/
    Public (no auth) — returns real live stats without storing anything.
    Used for the guest "Analyze My Profile" preview flow.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, platform, handle):
        supported = ('leetcode', 'codeforces')
        if platform not in supported:
            return Response({'detail': f'Unsupported platform: {platform}'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            raw = fetch_stats(platform, handle)
            raw.pop('topic_stats', None)   # keep response small
            raw['handle'] = handle
            raw['platform_name'] = platform
            return Response(raw)
        except ValueError as e:
            return Response({'detail': str(e)}, status=status.HTTP_404_NOT_FOUND)
        except RuntimeError as e:
            return Response({'detail': str(e)}, status=status.HTTP_502_BAD_GATEWAY)


class ValidateHandleView(APIView):
    """
    GET /api/analytics/validate/<platform>/<handle>/
    Always returns HTTP 200 with {valid: true/false, message: '...'}.
    (Using 200 for both so the frontend can read the body without api.js throwing.)
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, platform, handle):
        supported = ('leetcode', 'codeforces')
        if platform not in supported:
            return Response({'valid': True, 'message': 'Platform not validated server-side.'})

        is_valid = validate_handle(platform, handle)
        if is_valid:
            return Response({'valid': True, 'message': f"'{handle}' found on {platform}."})
        return Response(
            {'valid': False, 'message': f"'{handle}' not found on {platform}. Check your username."},
        )


class ConnectPlatformView(APIView):
    """
    POST /api/analytics/connect/
    Validates handle against real platform API, fetches real stats, saves to DB.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ConnectPlatformSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        platform = serializer.validated_data['platform_name']
        handle   = serializer.validated_data['handle'].strip()

        # --- validate handle exists on platform ---
        if not validate_handle(platform, handle):
            return Response(
                {'detail': f"Handle '{handle}' not found on {platform}. Please check your username."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # --- save/update profile (always do this, even if stat fetch fails) ---
        profile, created = PlatformProfile.objects.update_or_create(
            user=request.user,
            platform_name=platform,
            defaults={'handle': handle},
        )

        # --- fetch real stats ---
        fetch_warning = None
        try:
            raw = fetch_stats(platform, handle)
        except ValueError as e:
            # Only remove if newly created — never wipe an existing connected handle on update/sync error
            if created:
                profile.delete()
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except RuntimeError as e:
            # API blocked or network error — keep the profile handle saved,
            # return 200 with a warning so user knows stats aren't loaded yet.
            fetch_warning = str(e)
            raw = None

        if raw is not None:
            # strip topic_stats before saving to PlatformStats
            topic_stats_raw = raw.pop('topic_stats', [])

            stats, created_stats = PlatformStats.objects.update_or_create(
                profile=profile,
                defaults=raw,
            )

            # --- save topic stats ---
            for ts in topic_stats_raw:
                TopicStats.objects.update_or_create(
                    profile=profile,
                    topic_slug=ts['topic_slug'],
                    defaults={
                        'topic_name':      ts['topic_name'],
                        'problems_solved': ts['problems_solved'],
                    },
                )

            # Recalculate authentic Elo rating based on new platform solves
            request.user.recalculate_rating()

        resp_data = PlatformProfileSerializer(profile).data
        if fetch_warning:
            resp_data['warning'] = fetch_warning

        _invalidate_user_analytics_cache(request.user.id)
        return Response(
            resp_data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request):
        platform = request.data.get('platform_name') or request.query_params.get('platform_name')
        if not platform:
            return Response({'detail': 'platform_name is required'}, status=status.HTTP_400_BAD_REQUEST)
        count, _ = PlatformProfile.objects.filter(user=request.user, platform_name=platform).delete()
        _invalidate_user_analytics_cache(request.user.id)
        return Response({'detail': f'Disconnected {platform}', 'deleted': count > 0}, status=status.HTTP_200_OK)


def _invalidate_user_analytics_cache(user_id):
    """Safely drop cached analytics payloads after a connect/refresh/sync."""
    try:
        from django.core.cache import cache
        cache.delete_many([
            f'analytics_dash:{user_id}',
            f'analytics_weak:{user_id}',
            f'analytics_recent:{user_id}',
            f'ai_insight:{user_id}',
        ])
    except Exception:
        pass


class DashboardView(APIView):
    """
    GET /api/analytics/dashboard/
    Returns all connected platform profiles with real stats + summary.
    Cached per user (120s) for fast loads across Redis / LocMemCache.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        cache_key = f'analytics_dash:{request.user.id}'
        if request.query_params.get('refresh') != '1':
            try:
                cached = cache.get(cache_key)
                if cached is not None:
                    return Response(cached)
            except Exception:
                pass

        profiles = list(
            PlatformProfile.objects
            .filter(user=request.user)
            .select_related('stats')
            .prefetch_related('topic_stats')
        )

        data = PlatformProfileSerializer(profiles, many=True).data

        rated_platforms = [p for p in data if p.get('stats') and p['stats'].get('rating', 0) > 0]
        total_problems  = sum(p['stats']['problems_solved'] for p in data if p.get('stats'))
        total_contests  = sum(p['stats']['contests']        for p in data if p.get('stats'))
        avg_rating      = (
            sum(p['stats']['rating'] for p in rated_platforms) // len(rated_platforms)
            if rated_platforms else 0
        )
        platform_current_streaks = [p['stats'].get('streak', 0) for p in data if p.get('stats')]
        platform_max_streaks     = [p['stats'].get('max_streak', p['stats'].get('streak', 0)) for p in data if p.get('stats')]
        total_current_streak = max(platform_current_streaks) if platform_current_streaks else 0
        total_max_streak     = max(platform_max_streaks) if platform_max_streaks else 0

        # Authentic AlgoMind in-app streak (isolated from third-party platform streaks)
        app_streak = request.user.streak or 0

        payload = {
            'platforms': data,
            'summary': {
                'total_problems_solved':   total_problems,
                'total_contests':          total_contests,
                'average_rating':          avg_rating,
                'platforms_connected':     len(data),
                'streak':                  app_streak,
                'max_streak':              app_streak,
                'current_streak':          app_streak,
                'app_streak':              app_streak,
                'platform_current_streak': total_current_streak,
                'platform_max_streak':     total_max_streak,
            },
        }
        try:
            cache.set(cache_key, payload, timeout=120)
        except Exception:
            pass
        return Response(payload)


class WeakAreasView(APIView):
    """
    GET /api/analytics/weak-areas/
    Returns ranked list of weak topics based on solve rate.
    Cached per user (300s).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        cache_key = f'analytics_weak:{request.user.id}'
        if request.query_params.get('refresh') != '1':
            try:
                cached = cache.get(cache_key)
                if cached is not None:
                    return Response(cached)
            except Exception:
                pass

        profiles = list(
            PlatformProfile.objects
            .filter(user=request.user)
            .prefetch_related('topic_stats', 'stats')
        )

        if not profiles:
            return Response({'weak_areas': [], 'message': 'No platforms connected yet.'})

        topic_map: dict[str, dict] = {}
        for priority_platform in ('leetcode', 'codeforces'):
            for profile in profiles:
                if profile.platform_name != priority_platform:
                    continue
                for ts in profile.topic_stats.all():
                    slug = ts.topic_slug
                    if slug.startswith('*') or ts.topic_name.startswith('*'):
                        continue
                    if slug not in topic_map:
                        topic_map[slug] = {
                            'topic_name':     ts.topic_name,
                            'topic_slug':     slug,
                            'problems_solved': ts.problems_solved,
                            'platform':       profile.platform_name,
                        }
                    else:
                        topic_map[slug]['problems_solved'] += ts.problems_solved

        all_topics = sorted(topic_map.values(), key=lambda x: x['problems_solved'])
        n = len(all_topics)
        weak_count     = min(5, n)
        strength_count = min(3, n)

        for i, t in enumerate(all_topics):
            if i < weak_count:
                t['status'] = 'weak'
            elif i >= n - strength_count:
                t['status'] = 'strength'
            else:
                t['status'] = 'improving'

        payload = {
            'weak_areas': all_topics,
            'total_topics': n,
        }
        try:
            cache.set(cache_key, payload, timeout=300)
        except Exception:
            pass
        return Response(payload)


class RecentSubmissionsView(APIView):
    """
    GET /api/analytics/recent-submissions/
    Returns the last 15 accepted submissions from each connected platform,
    merged and sorted newest first. Cached 600s per user to avoid live
    LeetCode/Codeforces latency on every Analytics visit.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        cache_key = f'analytics_recent:{request.user.id}'
        if request.query_params.get('refresh') != '1':
            try:
                cached = cache.get(cache_key)
                if cached is not None:
                    return Response(cached)
            except Exception:
                pass

        profiles = PlatformProfile.objects.filter(user=request.user)
        all_subs = []

        for profile in profiles:
            fetcher = RECENT_FETCHERS.get(profile.platform_name)
            if fetcher:
                try:
                    subs = fetcher(profile.handle, limit=15)
                    all_subs.extend(subs)
                except Exception:
                    pass

        all_subs.sort(key=lambda x: x.get('timestamp', 0), reverse=True)
        payload = {'submissions': all_subs[:20]}
        try:
            cache.set(cache_key, payload, timeout=600)
        except Exception:
            pass
        return Response(payload)


class RefreshPlatformView(APIView):
    """
    POST /api/analytics/refresh/<platform>/
    Re-fetches real stats for a connected platform and updates the DB.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, platform):
        try:
            profile = PlatformProfile.objects.get(user=request.user, platform_name=platform)
        except PlatformProfile.DoesNotExist:
            return Response({'detail': f'{platform} not connected.'}, status=status.HTTP_404_NOT_FOUND)

        try:
            raw = fetch_stats(platform, profile.handle)
        except ValueError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except RuntimeError as e:
            return Response({'detail': str(e)}, status=status.HTTP_502_BAD_GATEWAY)

        topic_stats_raw = raw.pop('topic_stats', [])

        PlatformStats.objects.update_or_create(profile=profile, defaults=raw)

        for ts in topic_stats_raw:
            TopicStats.objects.update_or_create(
                profile=profile,
                topic_slug=ts['topic_slug'],
                defaults={
                    'topic_name':      ts['topic_name'],
                    'problems_solved': ts['problems_solved'],
                },
            )

        # Recalculate authentic Elo rating
        request.user.recalculate_rating()
        _invalidate_user_analytics_cache(request.user.id)

        return Response(PlatformProfileSerializer(profile).data)


def _sync_user_platforms_background(user_id):
    from django.contrib.auth import get_user_model
    User = get_user_model()
    try:
        user = User.objects.get(id=user_id)
        profiles = PlatformProfile.objects.filter(user=user)
        for profile in profiles:
            if not profile.handle:
                continue
            try:
                raw = fetch_stats(profile.platform_name, profile.handle)
                topic_stats_raw = raw.pop('topic_stats', [])
                PlatformStats.objects.update_or_create(profile=profile, defaults=raw)
                for ts in topic_stats_raw:
                    TopicStats.objects.update_or_create(
                        profile=profile,
                        topic_slug=ts['topic_slug'],
                        defaults={
                            'topic_name':      ts['topic_name'],
                            'problems_solved': ts['problems_solved'],
                        },
                    )
            except Exception:
                pass

        # Recalculate authentic Elo rating after all platforms synced
        user.recalculate_rating()
        _invalidate_user_analytics_cache(user_id)
    except Exception:
        pass


class SyncPlatformsView(APIView):
    """
    POST /api/analytics/sync/
    Enqueues an idempotent background platform sync job (1-minute bucket per user)
    using a durable BackgroundJob record and bounded worker pool.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from django.utils import timezone
        from .jobs import enqueue_job

        minute_bucket = timezone.now().strftime('%Y%m%d%H%M')
        idemp_key = f'user_sync:{request.user.id}:{minute_bucket}'
        job, created = enqueue_job(
            'user_platform_sync',
            idemp_key,
            user=request.user,
            dispatch=True,
        )

        return Response({
            'status': 'ok',
            'detail': 'Background platform sync dispatched.' if created else 'Sync already queued for this minute.',
            'job_id': job.id,
            'job_status': job.status,
            'rating': request.user.rating,
        }, status=status.HTTP_200_OK)


class VerifySolvedView(APIView):
    """
    POST /api/analytics/verify-solved/
    Body: { platform: 'leetcode', slug: 'climbing-stairs', difficulty: 'easy', is_plan: true }
    Returns { verified: true/false, already_credited: bool, points_awarded: int, new_rating: int, detail: '...' }
    Elo rules: 3 for easy, 4 for medium, 5 for hard.
    Extra 2 points on each if done from platform (+2 -> 5, 6, 7).
    Zero points awarded on resubmission.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        platform   = request.data.get('platform', 'leetcode').lower()
        slug       = request.data.get('slug', '').strip()
        difficulty = (request.data.get('difficulty') or '').strip().lower()
        is_plan    = bool(request.data.get('is_plan', False))

        if not slug:
            return Response({'verified': False, 'detail': 'Slug is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            profile = PlatformProfile.objects.get(user=request.user, platform_name=platform)
        except PlatformProfile.DoesNotExist:
            return Response({'verified': False, 'detail': f'{platform} not connected. Add your handle in Settings.'})

        from .models import VerifiedProblem
        from django.core.cache import cache

        # Fast path: already verified in DB — skip hitting LeetCode/Codeforces again
        if VerifiedProblem.objects.filter(user=request.user, platform=platform, slug=slug).exists():
            return Response({
                'verified': True,
                'already_credited': True,
                'points_awarded': 0,
                'new_rating': request.user.rating,
                'detail': 'Problem already solved. No points on resubmission.'
            })

        if platform == 'leetcode':
            from challenges.views import _lc_accepted_slugs
            accepted = {str(s).lower() for s in _lc_accepted_slugs(profile.handle, limit=100)}
            verified = slug.lower() in accepted
        elif platform == 'codeforces':
            from challenges.views import _cf_accepted_slugs
            accepted = {str(s).lower() for s in _cf_accepted_slugs(profile.handle, limit=200)}
            verified = slug.lower() in accepted
        else:
            return Response({'verified': False, 'detail': 'Unsupported platform.'})

        if verified:
            from django.db import transaction
            with transaction.atomic():
                _, created = VerifiedProblem.objects.get_or_create(
                    user=request.user,
                    platform=platform,
                    slug=slug,
                    defaults={'is_plan': is_plan},
                )
                if not created:
                    return Response({
                        'verified': True,
                        'already_credited': True,
                        'points_awarded': 0,
                        'new_rating': request.user.rating,
                        'detail': 'Problem already solved. No points on resubmission.'
                    })

                # Determine difficulty if not provided
                if not difficulty or difficulty not in ['easy', 'medium', 'hard']:
                    from dsa.models import Problem
                    p = Problem.objects.filter(slug=slug).first()
                    if p and p.difficulty:
                        difficulty = p.difficulty.lower()
                    else:
                        difficulty = 'easy'

                # Solves receive 3 for easy, 4 for medium, 5 for hard (no extra bonus)
                points = request.user.award_question_rating(difficulty)
                cache.delete_many([
                    f'analytics_dash:{request.user.id}',
                    f'analytics_weak:{request.user.id}',
                    'leaderboard_base:50',
                    'leaderboard_base:200',
                ])

            # Immediately update Redis accepted-slugs cache so solved-slugs/ reflects this instantaneously
            if platform == 'leetcode' and profile.handle:
                cache_key = f'lc_accepted_slugs:{profile.handle.lower()}'
                cached = cache.get(cache_key)
                if isinstance(cached, list) and slug not in cached:
                    cached.append(slug)
                    cache.set(cache_key, cached, timeout=600)

            return Response({
                'verified': True,
                'already_credited': False,
                'points_awarded': points,
                'new_rating': request.user.rating,
                'detail': f'Verified! +{points} rating points awarded.'
            })

        return Response({'verified': False, 'detail': 'Submission not found on platform.'})


class SolvedSlugsView(APIView):
    """
    GET /api/analytics/solved-slugs/
    Returns ALL known solved slugs for the authenticated user in ONE request
    (combines local VerifiedProblem DB records + a single cached LeetCode fetch
    with 10-minute TTL instead of calling LeetCode once per question).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        from .models import VerifiedProblem

        refresh = request.query_params.get('refresh') == '1'
        slugs = set(
            VerifiedProblem.objects.filter(user=request.user)
            .values_list('slug', flat=True)
        )

        # Single cached fetch from LeetCode (if connected)
        lc_profile = PlatformProfile.objects.filter(
            user=request.user, platform_name='leetcode'
        ).first()
        fetched_remote = False
        if lc_profile and lc_profile.handle:
            handle_key = lc_profile.handle.lower()
            cache_key = f'lc_accepted_slugs:{handle_key}'
            cooldown_key = f'lc_refresh_cd:{handle_key}'
            cached = cache.get(cache_key)
            # Allow forced refresh only once every 30s per handle to protect LeetCode rate limits
            can_refresh = refresh and not cache.get(cooldown_key)
            if cached is None or can_refresh:
                from challenges.views import _lc_accepted_slugs
                cached = list(_lc_accepted_slugs(lc_profile.handle, limit=100))
                cache.set(cache_key, cached, timeout=600)   # 10-min TTL
                cache.set(cooldown_key, 1, timeout=30)      # 30s anti-spam cooldown
                fetched_remote = True
            slugs.update(cached)

        return Response({
            'slugs': sorted(slugs),
            'count': len(slugs),
            'fetched_remote': fetched_remote,
        })


class RecordSolvedBatchView(APIView):
    """
    POST /api/analytics/record-solved-batch/
    Body: { platform: 'leetcode', slugs: ['two-sum', '3sum'] }
    Silently persists solved problem slugs detected while browsing into
    VerifiedProblem DB and updates the Redis accepted-slugs cache.
    No rating changes or notifications are emitted.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        import re
        from django.core.cache import cache
        from .models import VerifiedProblem

        platform = str(request.data.get('platform', 'leetcode')).strip().lower()
        if platform not in ('leetcode', 'codeforces'):
            return Response({'recorded': 0, 'detail': 'Unsupported platform.'}, status=status.HTTP_400_BAD_REQUEST)

        raw_slugs = request.data.get('slugs')
        if not isinstance(raw_slugs, list) or not raw_slugs:
            return Response({'recorded': 0})

        slug_re = re.compile(r'^[a-z0-9-]{1,140}$')
        clean_slugs = sorted({
            str(s).strip().lower()
            for s in raw_slugs[:200]
            if isinstance(s, str) and slug_re.match(str(s).strip().lower())
        })
        if not clean_slugs:
            return Response({'recorded': 0})

        existing = set(
            VerifiedProblem.objects.filter(
                user=request.user, platform=platform, slug__in=clean_slugs
            ).values_list('slug', flat=True)
        )
        new_slugs = [s for s in clean_slugs if s not in existing]
        if new_slugs:
            VerifiedProblem.objects.bulk_create(
                [
                    VerifiedProblem(user=request.user, platform=platform, slug=s, is_plan=False)
                    for s in new_slugs
                ],
                ignore_conflicts=True,
            )

        # Immediately update Redis accepted-slugs cache
        if platform == 'leetcode':
            lc_profile = PlatformProfile.objects.filter(
                user=request.user, platform_name='leetcode'
            ).first()
            if lc_profile and lc_profile.handle:
                cache_key = f'lc_accepted_slugs:{lc_profile.handle.lower()}'
                cached = cache.get(cache_key)
                if isinstance(cached, list):
                    merged = sorted(set(cached) | set(clean_slugs))
                    cache.set(cache_key, merged, timeout=600)

        return Response({'recorded': len(new_slugs), 'total': len(clean_slugs)})


class AdaptiveRecommendationsView(APIView):
    """
    GET /api/analytics/recommendations/?limit=6
    Returns explainable adaptive topic & problem recommendations driven by
    TopicMastery, spaced-repetition due dates, and recurring mistakes.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .adaptive import build_adaptive_recommendations
        try:
            limit = max(1, min(int(request.query_params.get('limit', 6)), 20))
        except (TypeError, ValueError):
            limit = 6
        return Response(build_adaptive_recommendations(request.user, limit=limit))


class JobStatusView(APIView):
    """
    GET /api/analytics/jobs/<pk>/
    Returns lifecycle status of a BackgroundJob owned by the authenticated user.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        from .models import BackgroundJob
        job = BackgroundJob.objects.filter(pk=pk, user=request.user).first()
        if not job:
            return Response({'detail': 'Job not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            'id': job.id,
            'job_type': job.job_type,
            'status': job.status,
            'attempts': job.attempts,
            'max_attempts': job.max_attempts,
            'result': job.result,
            'last_error': job.last_error,
            'created_at': job.created_at,
            'started_at': job.started_at,
            'completed_at': job.completed_at,
        })
