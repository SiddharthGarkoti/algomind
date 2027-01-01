from django.db import models
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework import serializers as drf_serializers
from .throttles import OTPThrottle, LoginThrottle

from .models import User, Notification
from .serializers import (
    RegisterSerializer, UserProfileSerializer,
    PublicUserSerializer, NotificationSerializer,
)



# ── Email-based JWT login (fixes simplejwt USERNAME_FIELD='email' quirk) ──────
class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Override simplejwt to explicitly use email for authentication.
    By default simplejwt uses USERNAME_FIELD but may fall back to 'username'
    in some versions — this ensures email+password always works.
    """
    username_field = 'email'

    def validate(self, attrs):
        email    = attrs.get('email', '')
        password = attrs.get('password', '')

        try:
            user = User.objects.get(email__iexact=email)
        except User.DoesNotExist:
            raise drf_serializers.ValidationError(
                {'detail': 'Invalid credentials.'}
            )

        if not user.check_password(password):
            raise drf_serializers.ValidationError(
                {'detail': 'Invalid credentials.'}
            )

        if not user.is_active:
            raise drf_serializers.ValidationError(
                {'detail': 'This account has been disabled.'}
            )

        refresh = RefreshToken.for_user(user)
        return {
            'access':  str(refresh.access_token),
            'refresh': str(refresh),
            'user':    UserProfileSerializer(user).data,
        }


class EmailLoginView(TokenObtainPairView):
    """POST /auth/login/ — accepts { email, password }"""
    serializer_class = EmailTokenObtainPairSerializer
    throttle_classes = [LoginThrottle]



# ── OTP Email Verification ─────────────────────────────────────────────────────
import random
import string
from django.core.cache import cache
from django.core.mail import send_mail
from django.conf import settings as django_settings


def _otp_cache_key(email):
    return f'algomind_reg_otp_{email.lower().strip()}'


def _forgot_otp_cache_key(email):
    return f'algomind_forgot_otp_{email.lower().strip()}'


def _send_otp_email(email, otp, purpose='register'):
    """
    Sends OTP email:
    1. If BREVO_API_KEY is configured, sends via Brevo REST API (HTTPS port 443).
       (Guaranteed to work on Render free tier where SMTP ports 587/465 are firewalled,
        and sends to ANY recipient with zero domain verification required).
    2. Otherwise, sends directly via Gmail SMTP (with Port 587 TLS -> Port 465 SSL fallback).
    """
    brevo_key = getattr(django_settings, 'BREVO_API_KEY', '').strip()

    is_reset = (purpose == 'reset')
    subject_title = "Password Reset Code" if is_reset else "Verification Code"
    heading = "Reset Your Password" if is_reset else "Verify Your Email Address"
    intro = (
        "Use the one-time code below to verify your password reset request. It expires in 10 minutes."
        if is_reset
        else "Use the one-time code below to verify your account. It expires in 10 minutes."
    )
    footer = (
        "If you did not request a password reset, please ignore this email or secure your account."
        if is_reset
        else "If you did not request this verification code, please ignore this email."
    )

    html_content = (
        f"<div style='font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#0f172a;border-radius:16px;color:#f8fafc;border:1px solid #1e293b;'>"
        f"<div style='margin-bottom:24px;'>"
        f"<span style='font-size:20px;font-weight:800;letter-spacing:-0.03em;color:#ffffff;'>Algo<span style='color:#6366f1;'>Mind</span></span>"
        f"</div>"
        f"<h2 style='font-size:20px;font-weight:700;color:#f8fafc;margin:0 0 12px 0;'>{heading}</h2>"
        f"<p style='color:#94a3b8;font-size:14px;line-height:1.6;margin:0 0 24px 0;'>{intro}</p>"
        f"<div style='background:#1e1b4b;border:1px solid #4338ca;padding:16px 24px;border-radius:12px;text-align:center;margin:0 0 24px 0;'>"
        f"<span style='font-family:monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#818cf8;'>{otp}</span>"
        f"</div>"
        f"<p style='color:#64748b;font-size:12px;line-height:1.5;margin:0;'>{footer}</p>"
        f"</div>"
    )
    plain_text = (
        f"Your AlgoMind {subject_title.lower()} is: {otp}\n\n"
        f"This code expires in 10 minutes. Do not share it with anyone.\n\n"
        f"{footer}"
    )

    # 1. PRIMARY: Brevo HTTPS REST API (Port 443 - Works on Render and locally, sends to ANY recipient)
    if brevo_key:
        try:
            import requests
            brevo_sender = getattr(django_settings, 'BREVO_SENDER_EMAIL', 'AlgoMind.Support@gmail.com')
            payload = {
                "sender": {"name": "AlgoMind", "email": brevo_sender},
                "to": [{"email": email}],
                "subject": f"AlgoMind — {subject_title}: {otp}",
                "htmlContent": html_content,
                "textContent": plain_text
            }
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                json=payload,
                headers={
                    "api-key": brevo_key,
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                timeout=10
            )
            if resp.status_code in (200, 201):
                print(f"[AlgoMind Email] Sent successfully via Brevo HTTPS API to {email}")
                return "brevo"
            else:
                print(f"[AlgoMind Email] Brevo API error ({resp.status_code}): {resp.text}. Falling back to SMTP...")
        except Exception as e:
            print(f"[AlgoMind Email] Brevo connection error ({e}). Falling back to SMTP...")

    # 2. SECONDARY / FALLBACK: Gmail SMTP Direct (for local dev or environments with open SMTP ports)
    import smtplib
    import ssl
    from email.mime.multipart import MIMEMultipart
    from email.mime.text import MIMEText

    user = getattr(django_settings, 'EMAIL_HOST_USER', 'AlgoMind.Support@gmail.com')
    pwd = getattr(django_settings, 'EMAIL_HOST_PASSWORD', '')
    from_header = f"AlgoMind <{user}>"

    msg = MIMEMultipart('alternative')
    msg['Subject'] = f"AlgoMind — {subject_title}: {otp}"
    msg['From'] = from_header
    msg['To'] = email
    msg['Reply-To'] = user

    text_part = MIMEText(plain_text, 'plain')
    html_part = MIMEText(html_content, 'html')
    msg.attach(text_part)
    msg.attach(html_part)

    # Try Port 587 STARTTLS (6s timeout)
    port_587_err = None
    try:
        with smtplib.SMTP('smtp.gmail.com', 587, timeout=6) as server:
            server.starttls()
            server.login(user, pwd)
            server.sendmail(user, [email], msg.as_string())
            return "smtp_587"
    except Exception as e:
        port_587_err = e
        print(f"[AlgoMind SMTP] Port 587 error ({e}). Attempting Port 465 SSL fallback...")

    # Try Port 465 SSL fallback
    try:
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL('smtp.gmail.com', 465, context=context, timeout=8) as server:
            server.login(user, pwd)
            server.sendmail(user, [email], msg.as_string())
            return "smtp_465"
    except Exception as e:
        raise Exception(f"Gmail SMTP failed on Port 587 ({port_587_err}) and Port 465 ({e})")





class SendOTPView(APIView):
    """
    POST /auth/send-otp/
    Body: { "email": "user@example.com" }

    Generates a 6-digit OTP, stores it in cache for 10 minutes, and
    sends it to the given email. Rate-limited to 1 request per 60s per email.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [OTPThrottle]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email or '@' not in email:
            return Response({'detail': 'A valid email address is required.'}, status=400)

        # Check if user already registered
        if User.objects.filter(email__iexact=email).exists():
            return Response({'detail': 'An account with this email already exists.'}, status=400)

        # Rate-limit: don't resend if a code was issued in the last 60 seconds
        rate_key = f'algomind_otp_rate_{email}'
        if cache.get(rate_key):
            return Response({'detail': 'Please wait 60 seconds before requesting another code.'}, status=429)

        # Generate 6-digit OTP
        otp = ''.join(random.choices(string.digits, k=6))
        cache.set(_otp_cache_key(email), otp, timeout=600)     # valid 10 minutes
        cache.set(rate_key, True, timeout=60)                   # rate-limit window

        # Send email (SMTP or Resend HTTPS REST API)
        delivery_error = None
        try:
            _send_otp_email(email, otp)
        except Exception as e:
            delivery_error = e
            if django_settings.DEBUG:
                print(f'\n=======================================================')
                print(f'[AlgoMind OTP DEV] Send error: {e}')
                print(f'[AlgoMind OTP DEV] OTP for {email}: {otp}')
                print(f'=======================================================\n')
            else:
                cache.delete(_otp_cache_key(email))
                cache.delete(rate_key)
                return Response({'detail': f'Failed to send email: {e}'}, status=500)

        resp = {'detail': 'Verification code sent. Check your inbox (and spam folder).'}
        is_dummy = getattr(django_settings, 'IS_DUMMY_EMAIL', False) or (
            'console' in getattr(django_settings, 'EMAIL_BACKEND', '').lower()
        )
        has_brevo = bool(getattr(django_settings, 'BREVO_API_KEY', '').strip())
        if django_settings.DEBUG and ((is_dummy and not has_brevo) or delivery_error):
            resp['dev_otp'] = otp
            resp['detail'] = f'Verification code generated! (Dev OTP: {otp})'

        return Response(resp)



def _check_otp_with_lockout(otp_key, attempt_key, submitted_otp, max_attempts=5):
    """Verify OTP from cache and invalidate it after max_attempts failed guesses."""
    stored = cache.get(otp_key)
    if not stored:
        return False, 'Verification code has expired or was not requested. Please click "Resend code".'
    if stored != submitted_otp:
        attempts = (cache.get(attempt_key) or 0) + 1
        if attempts >= max_attempts:
            cache.delete(otp_key)
            cache.delete(attempt_key)
            return False, 'Too many incorrect attempts. Please request a new verification code.'
        cache.set(attempt_key, attempts, timeout=600)
        return False, 'Incorrect verification code. Please check and try again.'
    cache.delete(attempt_key)
    return True, None


class VerifyOTPView(APIView):
    """
    POST /auth/verify-otp/
    Body: { "email": "...", "otp": "123456" }
    Returns 200 if valid, 400 if invalid/expired.
    Does NOT consume the OTP — consumption happens at register time.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [OTPThrottle]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        otp   = (request.data.get('otp')   or '').strip()
        ok, err = _check_otp_with_lockout(_otp_cache_key(email), f'algomind_otp_attempts_{email}', otp)
        if not ok:
            return Response({'detail': err}, status=400)
        return Response({'detail': 'Code verified.'})


class ForgotPasswordSendOTPView(APIView):
    """
    POST /auth/forgot-password/send-otp/
    Body: { "email": "user@example.com" }
    Generates 6-digit OTP for password reset, sends email. Rate-limited to 60s per email.
    Returns a generic message to avoid revealing whether an account exists.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [OTPThrottle]

    GENERIC_MSG = 'If the account is valid, a reset email has been sent.'

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email or '@' not in email:
            return Response({'detail': 'A valid email address is required.'}, status=400)

        # Rate-limit: 60s
        rate_key = f'algomind_forgot_rate_{email}'
        if cache.get(rate_key):
            return Response({'detail': 'Please wait 60 seconds before requesting another reset code.'}, status=429)
        cache.set(rate_key, True, timeout=60)

        # Do not reveal whether the account exists
        try:
            User.objects.get(email__iexact=email)
        except User.DoesNotExist:
            return Response({'detail': self.GENERIC_MSG})

        # Generate 6-digit OTP
        otp = ''.join(random.choices(string.digits, k=6))
        cache.set(_forgot_otp_cache_key(email), otp, timeout=600)  # 10 minutes
        cache.delete(f'algomind_forgot_attempts_{email}')

        delivery_error = None
        try:
            _send_otp_email(email, otp, purpose='reset')
        except Exception as e:
            delivery_error = e
            if django_settings.DEBUG:
                print(f'\n=======================================================')
                print(f'[AlgoMind Forgot Password DEV] Send error: {e}')
                print(f'[AlgoMind Forgot Password DEV] OTP for {email}: {otp}')
                print(f'=======================================================\n')
            else:
                cache.delete(_forgot_otp_cache_key(email))
                cache.delete(rate_key)
                return Response({'detail': f'Failed to send email: {e}'}, status=500)

        resp = {'detail': self.GENERIC_MSG}
        is_dummy = getattr(django_settings, 'IS_DUMMY_EMAIL', False) or (
            'console' in getattr(django_settings, 'EMAIL_BACKEND', '').lower()
        )
        has_brevo = bool(getattr(django_settings, 'BREVO_API_KEY', '').strip())
        if django_settings.DEBUG and ((is_dummy and not has_brevo) or delivery_error):
            resp['dev_otp'] = otp
            resp['detail'] = f'Reset code generated! (Dev OTP: {otp})'

        return Response(resp)


class ForgotPasswordVerifyOTPView(APIView):
    """
    POST /auth/forgot-password/verify-otp/
    Body: { "email": "...", "otp": "123456" }
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [OTPThrottle]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        otp   = (request.data.get('otp') or '').strip()
        ok, err = _check_otp_with_lockout(_forgot_otp_cache_key(email), f'algomind_forgot_attempts_{email}', otp)
        if not ok:
            return Response({'detail': err}, status=400)
        return Response({'detail': 'Code verified.'})


class ForgotPasswordResetView(APIView):
    """
    POST /auth/forgot-password/reset/
    Body: { "email": "...", "otp": "123456", "password": "...", "password2": "..." }
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [OTPThrottle]

    def post(self, request):
        email     = (request.data.get('email') or '').strip().lower()
        otp       = (request.data.get('otp') or '').strip()
        password  = request.data.get('password') or ''
        password2 = request.data.get('password2') or ''

        if not email or not otp:
            return Response({'detail': 'Email and verification code are required.'}, status=400)

        stored = cache.get(_forgot_otp_cache_key(email))
        if not stored or stored != otp:
            return Response({'detail': 'Verification code is invalid or has expired.'}, status=400)

        if not password or len(password) < 8:
            return Response({'detail': 'Password must be at least 8 characters long.'}, status=400)

        if password != password2:
            return Response({'detail': 'Passwords do not match.'}, status=400)

        try:
            user = User.objects.get(email__iexact=email)
        except User.DoesNotExist:
            return Response({'detail': 'No account found with this email address.'}, status=404)

        user.set_password(password)
        user.save(update_fields=['password'])

        # Invalidate OTP after successful reset
        cache.delete(_forgot_otp_cache_key(email))
        rate_key = f'algomind_forgot_rate_{email}'
        cache.delete(rate_key)

        return Response({'detail': 'Password reset successful! You can now sign in with your new password.'})


class RegisterView(generics.CreateAPIView):

    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        email = (request.data.get('email') or '').strip().lower()
        otp   = (request.data.get('otp')   or '').strip()

        # Require OTP verification before account creation
        stored = cache.get(_otp_cache_key(email))
        if not stored:
            return Response(
                {'detail': 'Verification code has expired or was not requested. Please click "Resend code".'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if stored != otp:
            return Response(
                {'detail': 'Incorrect verification code. Please check and try again.'},
                status=status.HTTP_400_BAD_REQUEST,
            )


        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user    = serializer.save()
        cache.delete(_otp_cache_key(email))      # consume the OTP
        refresh = RefreshToken.for_user(user)
        return Response({
            'user':    UserProfileSerializer(user).data,
            'refresh': str(refresh),
            'access':  str(refresh.access_token),
        }, status=status.HTTP_201_CREATED)


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except Exception:
                pass
        return Response({'detail': 'Logged out.'})


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class   = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        user  = self.request.user
        now   = timezone.now()
        today = now.date()
        # Use .date() comparison so streak works with the new DateTimeField
        last_date = user.last_active.date() if user.last_active else None

        # In-app activity streak tracking (AlgoMind streak)
        if last_date != today:
            yesterday   = today - timezone.timedelta(days=1)
            user.streak = (user.streak + 1) if last_date == yesterday else 1

        # Sanity safeguard: authentic in-app streak cannot be contaminated by 3rd-party platform numbers
        if user.streak > 100:
            user.streak = 1

        # Only update last_active if >= 60s old to avoid redundant writes on rapid requests
        should_save = last_date != today or not user.last_active or (now - user.last_active).total_seconds() >= 60
        if should_save:
            user.last_active = now
            user.save(update_fields=['streak', 'last_active'])
        if self.request.method == 'GET' and last_date != today:
            user.recalculate_rating()
        return user

    def update(self, request, *args, **kwargs):
        user = self.get_object()
        remove_avatar = request.data.get('remove_avatar') in (True, 'true', 'True', '1', 1)
        if remove_avatar:
            if user.avatar:
                user.avatar.delete(save=False)
            user.avatar = None
            user.avatar_data = ''
            user.save(update_fields=['avatar', 'avatar_data'])
        elif 'avatar' in request.FILES:
            uploaded = request.FILES['avatar']
            if uploaded.size > 5 * 1024 * 1024:
                return Response({'detail': 'Avatar image must be 5 MB or smaller.'}, status=400)
            try:
                import base64
                import io
                from PIL import Image, ImageOps
                img = Image.open(uploaded)
                img = ImageOps.exif_transpose(img).convert('RGB')
                img.thumbnail((256, 256))
                buf = io.BytesIO()
                img.save(buf, format='JPEG', quality=82, optimize=True)
                b64 = base64.b64encode(buf.getvalue()).decode('ascii')
                user.avatar_data = f'data:image/jpeg;base64,{b64}'
                user.save(update_fields=['avatar_data'])
                uploaded.seek(0)
            except Exception:
                pass
        return super().update(request, *args, **kwargs)


class PublicProfileView(APIView):
    """
    GET /api/auth/profile/<username>/
    Public profile inspect endpoint with real-time data:
    - User name, avatar, bio, AlgoMind streak, Elo rating (no level)
    - Real-time friendship status ('self', 'friends', 'request_sent', 'request_received', 'none')
    - Connected platform info (unless hidden by user's privacy setting)
    - Completed plans and activity metrics
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, username):
        target_user = User.objects.filter(username__iexact=username).first()
        if not target_user:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Auto-update LeetCode profiles once a day for users who have not logged in
        today = timezone.now().date()
        is_logged_in_today = bool(target_user.last_active and target_user.last_active.date() == today)
        if not is_logged_in_today:
            from analytics.sync_tasks import sync_single_profile
            for p in target_user.platform_profiles.all():
                st = getattr(p, 'stats', None)
                if not st or not st.last_updated or st.last_updated.date() < today:
                    sync_single_profile(p)

        from analytics.sync_tasks import trigger_daily_sync_background
        trigger_daily_sync_background()

        # Recalculate only if rating isn't initialized yet
        if not target_user.rating:
            target_user.recalculate_rating()

        # Friendship status
        friendship_status = 'unauthenticated'
        if request.user.is_authenticated:
            if request.user == target_user:
                friendship_status = 'self'
            else:
                from friends.models import Friendship, FriendRequest
                from django.db.models import Q
                if Friendship.objects.filter(
                    Q(user1=request.user, user2=target_user) | Q(user1=target_user, user2=request.user)
                ).exists():
                    friendship_status = 'friends'
                elif FriendRequest.objects.filter(sender=request.user, receiver=target_user, status='pending').exists():
                    friendship_status = 'request_sent'
                elif FriendRequest.objects.filter(sender=target_user, receiver=request.user, status='pending').exists():
                    friendship_status = 'request_received'
                else:
                    friendship_status = 'none'

        is_self = request.user.is_authenticated and request.user.id == target_user.id
        platforms_hidden = bool(target_user.hide_connected_platforms and not is_self)

        platforms_data = []
        recent_submissions = []
        if not platforms_hidden:
            from django.core.cache import cache
            from analytics.fetcher import RECENT_FETCHERS
            platform_objs = list(target_user.platform_profiles.select_related('stats').all())
            for p in platform_objs:
                st = getattr(p, 'stats', None)
                easy = st.easy_solved if st else 0
                hard = st.hard_solved if st else 0
                total = st.problems_solved if st else 0
                med = st.medium_solved if (st and st.medium_solved is not None and st.medium_solved > 0) else max(0, total - easy - hard)
                platforms_data.append({
                    'platform_name': p.platform_name,
                    'handle': p.handle,
                    'problems_solved': total,
                    'rating': st.rating if st else 0,
                    'contests': st.contests if st else 0,
                    'streak': st.streak if st else 0,
                    'max_streak': st.max_streak if st else 0,
                    'easy_solved': easy,
                    'medium_solved': med,
                    'hard_solved': hard,
                    'last_updated': st.last_updated.isoformat() if st and st.last_updated else None,
                })

            # Cached recent submissions (10-min Redis TTL per user) so Inspect stays fast and safe
            rec_cache_key = f'public_recent:{target_user.id}'
            cached_subs = None
            try:
                cached_subs = cache.get(rec_cache_key)
            except Exception:
                pass

            if cached_subs is None:
                subs_acc = []
                for p in platform_objs:
                    fetcher = RECENT_FETCHERS.get(p.platform_name)
                    if fetcher and p.handle:
                        try:
                            subs_acc.extend(fetcher(p.handle, limit=6) or [])
                        except Exception:
                            pass
                subs_acc.sort(key=lambda x: x.get('timestamp', 0), reverse=True)
                cached_subs = subs_acc[:4]
                try:
                    cache.set(rec_cache_key, cached_subs, timeout=600)
                except Exception:
                    pass
            recent_submissions = cached_subs

        # Completed plans count
        from analytics.models import CompletedPlan
        completed_plans_count = CompletedPlan.objects.filter(user=target_user).count()

        avatar_url = request.build_absolute_uri(target_user.avatar.url) if target_user.avatar else None

        return Response({
            'id': target_user.id,
            'username': target_user.username,
            'bio': target_user.bio or '',
            'streak': target_user.streak or 0,
            'rating': target_user.rating or 1000,
            'avatar': avatar_url,
            'date_joined': target_user.date_joined,
            'is_admin': target_user.is_admin,
            'plan_tier': target_user.plan_tier,
            'friendship_status': friendship_status,
            'hide_connected_platforms': target_user.hide_connected_platforms,
            'platforms_hidden': platforms_hidden,
            'platforms': platforms_data,
            'recent_submissions': recent_submissions,
            'completed_plans_count': completed_plans_count,
        })


class LeaderboardView(APIView):
    """
    GET /api/auth/leaderboard/?limit=50
    Returns top users ranked by rating, with online status omitted (no WS yet).
    Excludes developer and staff admin profiles from public leaderboard.
    When the requesting user is authenticated, injects their own entry.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from analytics.sync_tasks import trigger_daily_sync_background
        trigger_daily_sync_background()

        from django.core.cache import cache
        limit = min(int(request.query_params.get('limit', 50)), 200)
        base_cache_key = f'leaderboard_base:{limit}'
        base_data = None
        try:
            base_data = cache.get(base_cache_key)
        except Exception:
            pass

        if base_data is None:
            base_qs = (
                User.objects
                .exclude(is_staff=True)
                .exclude(is_superuser=True)
                .exclude(is_admin=True)
                .exclude(username__iexact='Siddharth')
                .exclude(username__iexact='godninja')
            )
            top_users = list(base_qs.order_by('-rating')[:limit])
            total_count = len(top_users) if len(top_users) < limit else base_qs.count()
            rows = []
            for rank, u in enumerate(top_users, start=1):
                rows.append({
                    'rank':     rank,
                    'id':       u.id,
                    'username': u.username,
                    'avatar':   request.build_absolute_uri(u.avatar.url) if u.avatar else None,
                    'rating':   u.rating,
                    'streak':   u.streak,
                    'is_self':  False,
                })
            base_data = {'rows': rows, 'total': total_count}
            try:
                cache.set(base_cache_key, base_data, timeout=60)
            except Exception:
                pass

        result = [
            {**row, 'is_self': (request.user.is_authenticated and request.user.id == row['id'])}
            for row in base_data['rows']
        ]
        total_count = base_data['total']

        # If the authenticated user is not in the top list and is not a dev, append their entry
        if request.user.is_authenticated:
            me = request.user
            is_dev = me.is_staff or me.is_superuser or me.is_admin or me.username.lower() in ('siddharth', 'godninja')
            if not is_dev:
                in_list = any(e['is_self'] for e in result)
                if not in_list:
                    rank = (
                        User.objects
                        .exclude(is_staff=True)
                        .exclude(is_superuser=True)
                        .exclude(is_admin=True)
                        .exclude(username__iexact='Siddharth')
                        .exclude(username__iexact='godninja')
                        .filter(rating__gt=me.rating)
                        .count() + 1
                    )
                    result.append({
                        'rank':     rank,
                        'id':       me.id,
                        'username': me.username,
                        'avatar':   request.build_absolute_uri(me.avatar.url) if me.avatar else None,
                        'rating':   me.rating,
                        'streak':   me.streak,
                        'is_self':  True,
                    })

        return Response({'leaderboard': result, 'total': total_count})


class UserSearchView(APIView):
    """
    GET /api/auth/search/?q=<query>
    Search users by username (for adding friends).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q = request.query_params.get('q', '').strip()
        if len(q) < 2:
            return Response({'results': []})

        users = User.objects.filter(username__icontains=q).exclude(id=request.user.id)[:20]
        return Response({'results': PublicUserSerializer(users, many=True).data})


# ── Notification views ────────────────────────────────────────────────────────

class NotificationListView(generics.ListAPIView):
    """
    GET /api/auth/notifications/?limit=30
    Returns the latest notifications for the authenticated user.
    Includes streak-at-risk system notification if streak > 0 and user
    hasn't solved today (last_active < today).
    """
    serializer_class   = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        limit = min(int(self.request.query_params.get('limit', 30)), 100)
        return Notification.objects.filter(recipient=self.request.user).order_by('-created_at')[:limit]

    def list(self, request, *args, **kwargs):
        limit   = min(int(request.query_params.get('limit', 30)), 100)
        # Auto-expire party_invite notifications for parties that are finished or deleted
        invite_ids = list(
            Notification.objects.filter(
                recipient=request.user,
                notif_type='party_invite',
                related_id__isnull=False,
            ).values_list('related_id', flat=True)
        )
        if invite_ids:
            from challenges.models import Party
            active_party_ids = set(
                Party.objects.filter(id__in=invite_ids, status='waiting').values_list('id', flat=True)
            )
            stale_ids = [pid for pid in invite_ids if pid not in active_party_ids]
            if stale_ids:
                Notification.objects.filter(
                    recipient=request.user,
                    notif_type='party_invite',
                    related_id__in=stale_ids,
                ).delete()

        base_qs = Notification.objects.filter(recipient=request.user).order_by('-created_at')
        unread  = base_qs.filter(read=False).count()   # count BEFORE slicing
        qs      = base_qs[:limit]
        data    = NotificationSerializer(qs, many=True).data

        # Inject a live "streak at risk" system notification if applicable
        user  = request.user
        today = timezone.now().date()
        streak_at_risk = (
            user.streak > 0 and
            user.last_active is not None and
            user.last_active.date() < today  # .date() because last_active is now DateTimeField
        )

        return Response({
            'notifications': data,
            'unread':        unread,
            'streak_at_risk': streak_at_risk,
        })


class MarkNotificationReadView(APIView):
    """POST /api/auth/notifications/<pk>/read/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        updated = Notification.objects.filter(
            pk=pk, recipient=request.user, read=False
        ).update(read=True)
        return Response({'marked': updated > 0})


class MarkAllNotificationsReadView(APIView):
    """POST /api/auth/notifications/read-all/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        count = Notification.objects.filter(
            recipient=request.user, read=False
        ).update(read=True)
        return Response({'marked': count})


class DeleteNotificationView(APIView):
    """DELETE or POST /api/auth/notifications/<id>/delete/"""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        return self._handle_delete(request, pk)

    def post(self, request, pk):
        return self._handle_delete(request, pk)

    def _handle_delete(self, request, pk):
        from .models import Notification
        try:
            notif = Notification.objects.get(pk=pk, recipient=request.user)
            notif.delete()
            return Response({'detail': 'Deleted'}, status=200)
        except Notification.DoesNotExist:
            return Response({'detail': 'Not found'}, status=404)


class FriendOnlineStatusView(APIView):
    """
    GET /api/auth/friends/online/
    Returns which friends were active today (last_active == today).
    Also marks the current user as online (updates last_active).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        cache_key = f'friends_online:{request.user.id}'
        try:
            cached = cache.get(cache_key)
            if cached is not None:
                return Response(cached)
        except Exception:
            pass

        from friends.models import Friendship
        now           = timezone.now()
        five_mins_ago = now - timezone.timedelta(minutes=5)

        friendships = Friendship.objects.filter(
            models.Q(user1=request.user) | models.Q(user2=request.user)
        ).select_related('user1', 'user2')

        online_friends = []
        for fs in friendships:
            friend    = fs.user2 if fs.user1_id == request.user.id else fs.user1
            is_online = (
                friend.last_active is not None and
                friend.last_active >= five_mins_ago
            )
            online_friends.append({
                'id':        friend.id,
                'username':  friend.username,
                'is_online': is_online,
                'avatar':    request.build_absolute_uri(friend.avatar.url) if friend.avatar else None,
            })

        payload = {'friends': online_friends}
        try:
            cache.set(cache_key, payload, timeout=30)
        except Exception:
            pass
        return Response(payload)


class AIInsightNotificationView(APIView):
    """
    GET /api/auth/ai-insight/
    Returns a dynamic AI-generated insight message for the notification card
    based on real user data (streak, rating, weak areas, friends to beat).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        insight_notif_key = f'ai_insight_notif:{request.user.id}'
        try:
            cached = cache.get(insight_notif_key)
            if cached is not None:
                return Response(cached)
        except Exception:
            pass

        from friends.models import Friendship
        from analytics.models import PlatformProfile
        user = request.user
        UserClass = type(user)

        rating = user.rating or 0
        streak = user.streak or 0
        insights = []

        # 1. Top 5 Global Rank Logic
        higher_rated_count = UserClass.objects.filter(rating__gt=rating).count()
        rank = higher_rated_count + 1

        if rank > 5:
            # We are not top 5. Find the gap to the 5th place user.
            top_5 = UserClass.objects.order_by('-rating')[:5]
            if len(top_5) == 5:
                fifth_rating = top_5[4].rating or 0
                gap = fifth_rating - rating
                if gap > 0:
                    insights.append(f"Gain *{gap} rating* to enter the *Top 5*!")
        else:
            insights.append(f"You are ranked *#{rank}* globally! Defend your spot.")

        # 2. Friend Rival Logic
        friendships = Friendship.objects.filter(
            models.Q(user1=request.user) | models.Q(user2=request.user)
        ).select_related('user1', 'user2')
        
        closest_rival = None
        smallest_gap = float('inf')
        
        for fs in friendships:
            friend = fs.user2 if fs.user1_id == user.id else fs.user1
            f_rating = friend.rating or 0
            if f_rating > rating:
                gap = f_rating - rating
                if gap < smallest_gap:
                    smallest_gap = gap
                    closest_rival = friend

        if closest_rival:
            insights.append(f"Gain *{smallest_gap} rating* to beat *{closest_rival.username}*!")

        # 3. Streak Milestone Logic
        milestones = [7, 30, 50, 100, 365]
        next_milestone = next((m for m in milestones if m > streak), None)
        if next_milestone:
            days_left = next_milestone - streak
            insights.append(f"Solve for *{days_left} more days* to hit your *{next_milestone}-day* milestone!")

        # 4. Weak Areas Logic
        for profile in PlatformProfile.objects.filter(user=user)[:1]:
            weak = profile.topic_stats.order_by('problems_solved').first()
            if weak:
                insights.append(f"Master *{weak.topic_name}* to push your *rating*.")

        # Ensure we have at least a few
        if len(insights) < 3:
            insights.append("Solve *1 more* problem to solidify your *knowledge* today!")

        payload = {'insights': insights[:4]}
        try:
            cache.set(insight_notif_key, payload, timeout=300)  # 5-min Redis cache
        except Exception:
            pass
        return Response(payload)


class MentorAnalysisView(APIView):
    """
    GET /api/auth/mentor-analysis/
    Returns a real AI-generated coach card:
      - specialist: the topic the user is weakest in (used as card subtitle)
      - observation: what the AI noticed about their recent performance
      - insight: a deeper insight about their pattern
      - weakness: the specific gap/misconception
      - direction: one concrete action to take
    Falls back to data-driven hardcoded messages if AI is unavailable.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        from analytics.models import TopicStats, PlatformStats, PlatformProfile
        from ai_engine.services import call_ai

        user = request.user
        insight_cache_key = f'ai_insight:{user.id}'
        try:
            cached = cache.get(insight_cache_key)
            if cached is not None:
                return Response(cached)
        except Exception:
            pass

        # Gather all topic stats across all platforms
        all_topic_stats = []
        for profile in PlatformProfile.objects.filter(user=user).prefetch_related('topic_stats', 'stats'):
            for ts in profile.topic_stats.order_by('problems_solved'):
                all_topic_stats.append({
                    'topic': ts.topic_name,
                    'slug':  ts.topic_slug,
                    'solved': ts.problems_solved,
                    'platform': profile.platform_name,
                })

        # Sort: weakest first
        all_topic_stats.sort(key=lambda x: x['solved'])

        # Aggregate easy/medium/hard across platforms
        total_easy = total_medium = total_hard = 0
        for profile in PlatformProfile.objects.filter(user=user):
            try:
                s = profile.stats
                total_easy   += s.easy_solved
                total_medium += s.medium_solved
                total_hard   += s.hard_solved
            except Exception:
                pass

        total_solved = total_easy + total_medium + total_hard
        streak = user.streak
        rating = user.rating

        weak_topics  = [t for t in all_topic_stats if t['solved'] <= 5][:3]
        strong_topics = sorted(all_topic_stats, key=lambda x: -x['solved'])[:2]

        weak_str   = ', '.join(f"{t['topic']} ({t['solved']} solved)" for t in weak_topics) or 'none identified'
        strong_str = ', '.join(f"{t['topic']} ({t['solved']} solved)" for t in strong_topics) or 'none yet'
        specialist = weak_topics[0]['topic'] if weak_topics else (strong_topics[0]['topic'] if strong_topics else 'DSA')

        prompt = (
            f"You are an expert DSA coach reviewing a student's profile.\n"
            f"Student stats: {total_solved} total solved (Easy {total_easy}, Medium {total_medium}, Hard {total_hard}), "
            f"Rating {rating}, {streak}-day streak.\n"
            f"Weak areas (fewest problems solved): {weak_str}.\n"
            f"Strong areas: {strong_str}.\n\n"
            f"Write a short coaching card in JSON with exactly these keys:\n"
            f"  observation: one sentence (max 15 words) about what you noticed\n"
            f"  insight: one sentence (max 15 words) about a pattern you see\n"
            f"  weakness: one sentence (max 15 words) naming the specific gap\n"
            f"  direction: one concrete action (max 12 words)\n"
            f"  specialist: the single weakest topic name (1-3 words)\n"
            f"Be specific and dynamic. Use the actual topic names. Output only valid JSON, no extra text."
        )

        try:
            raw = call_ai('insight', prompt).strip()
            # Strip markdown code fences if present
            if raw.startswith('```'):
                raw = raw.split('```')[1]
                if raw.startswith('json'):
                    raw = raw[4:]
            import json
            data = json.loads(raw.strip())
            # Validate required keys
            for key in ('observation', 'insight', 'weakness', 'direction', 'specialist'):
                if key not in data:
                    raise ValueError(f'Missing key: {key}')
        except Exception:
            # Fallback: data-driven hardcoded messages
            if weak_topics:
                w = weak_topics[0]['topic']
                data = {
                    'specialist': w,
                    'observation': f"You've solved very few {w} problems so far.",
                    'insight': 'Medium problems are your current bottleneck.' if total_medium > total_hard else 'Easy problems dominate your solve history.',
                    'weakness': f'{w} fundamentals need more practice.',
                    'direction': f'Solve 3 {w} problems this week.',
                }
            elif total_solved == 0:
                data = {
                    'specialist': 'Getting Started',
                    'observation': "No problems solved yet — let's change that.",
                    'insight': 'Consistent daily practice builds intuition fast.',
                    'weakness': 'No data yet to pinpoint weaknesses.',
                    'direction': 'Solve one Easy problem today to start.',
                }
            else:
                data = {
                    'specialist': strong_topics[0]['topic'] if strong_topics else 'DSA',
                    'observation': f"You've solved {total_solved} problems — good momentum!",
                    'insight': 'Focus on harder problems to level up your rating.',
                    'weakness': 'Hard problems are underrepresented in your history.',
                    'direction': 'Try one Hard problem to push your limits.',
                }

        try:
            cache.set(insight_cache_key, data, timeout=900)  # 15-min cache (avoids LLM call on every page)
        except Exception:
            pass
        return Response(data)

class AwardPlanCompletionView(APIView):
    """
    POST /auth/award-plan-completion/
    Gives user exactly 15 rating points once per topic completed.
    No points on resubmission.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        topic_id = (request.data.get('topic_id') or '').strip()
        if not topic_id:
            return Response({'detail': 'topic_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        from analytics.models import CompletedPlan
        already_completed = CompletedPlan.objects.filter(user=request.user, topic_id=topic_id).exists()
        if already_completed:
            return Response({
                'detail': 'Topic plan already completed. No points on resubmission.',
                'awarded': 0,
                'new_rating': request.user.rating
            })

        CompletedPlan.objects.create(user=request.user, topic_id=topic_id)
        request.user.award_plan_completion()  # +15 rating

        return Response({
            'detail': 'Plan topic completed, +15 rating awarded!',
            'awarded': 15,
            'new_rating': request.user.rating
        })

def _send_support_email(name: str, email: str, message: str):
    support_recipient = getattr(django_settings, 'EMAIL_HOST_USER', 'AlgoMind.Support@gmail.com')
    brevo_key = getattr(django_settings, 'BREVO_API_KEY', '')

    html_content = (
        f"<div style='font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;max-width:540px;margin:0 auto;background:#0d0e12;border:1px solid #1e2029;border-radius:16px;padding:32px;color:#f8fafc;'>"
        f"<div style='display:flex;align-items:center;gap:12px;margin-bottom:24px;'>"
        f"<div style='width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#6366f1,#a855f7);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;'>⚡</div>"
        f"<span style='font-size:18px;font-weight:800;letter-spacing:-0.5px;'>AlgoMind Support</span>"
        f"</div>"
        f"<h2 style='font-size:18px;font-weight:700;color:#f8fafc;margin:0 0 16px 0;'>New Support Inquiry</h2>"
        f"<p style='color:#94a3b8;font-size:13px;margin:0 0 8px 0;'><strong>From:</strong> {name} ({email})</p>"
        f"<div style='background:#181920;border:1px solid #2a2c38;padding:16px;border-radius:10px;margin:16px 0;font-size:14px;line-height:1.6;color:#e2e8f0;white-space:pre-wrap;'>"
        f"{message}"
        f"</div>"
        f"<p style='color:#64748b;font-size:12px;margin-top:20px;'>Reply directly to this email to contact the user.</p>"
        f"</div>"
    )
    plain_text = f"New Support Inquiry from {name} ({email}):\n\n{message}"

    if brevo_key:
        try:
            import requests
            brevo_sender = getattr(django_settings, 'BREVO_SENDER_EMAIL', 'AlgoMind.Support@gmail.com')
            payload = {
                "sender": {"name": f"{name} via AlgoMind", "email": brevo_sender},
                "to": [{"email": support_recipient}],
                "replyTo": {"email": email, "name": name},
                "subject": f"[AlgoMind Support] Inquiry from {name}",
                "htmlContent": html_content,
                "textContent": plain_text
            }
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                json=payload,
                headers={
                    "api-key": brevo_key,
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                timeout=10
            )
            if resp.status_code in (200, 201):
                return
        except Exception:
            pass

    try:
        import smtplib
        from email.mime.multipart import MIMEMultipart
        from email.mime.text import MIMEText

        pwd = getattr(django_settings, 'EMAIL_HOST_PASSWORD', '')
        if not pwd or 'app_password' in pwd:
            return
        msg = MIMEMultipart('alternative')
        msg['Subject'] = f"[AlgoMind Support] Inquiry from {name}"
        msg['From'] = f"AlgoMind <{support_recipient}>"
        msg['To'] = support_recipient
        msg['Reply-To'] = email
        msg.attach(MIMEText(plain_text, 'plain'))
        msg.attach(MIMEText(html_content, 'html'))

        with smtplib.SMTP('smtp.gmail.com', 587, timeout=6) as server:
            server.starttls()
            server.login(support_recipient, pwd)
            server.sendmail(support_recipient, [support_recipient], msg.as_string())
    except Exception as e:
        print(f"[Support Email SMTP Error] {e}")


class SetPlanTierView(APIView):
    """
    POST /auth/set-plan-tier/
    Body: { "plan_tier": "basic" | "plus" | "pro" }
    Dev/admin only. Gated behind DEBUG=True or is_staff.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from django.conf import settings as _s
        if not (_s.DEBUG or request.user.is_staff or request.user.is_superuser):
            return Response({'detail': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)
        tier = (request.data.get('plan_tier') or 'basic').strip().lower()
        if tier not in ('basic', 'plus', 'pro'):
            return Response({'detail': 'Invalid plan tier. Valid options: basic, plus, pro.'}, status=status.HTTP_400_BAD_REQUEST)

        request.user.plan_tier = tier
        request.user.save(update_fields=['plan_tier'])
        serializer = UserProfileSerializer(request.user, context={'request': request})
        return Response({
            'detail': f'Plan successfully updated to {tier.upper()} (Testing Mode).',
            'plan_tier': tier,
            'user': serializer.data
        })


class ContactSupportView(APIView):
    """
    POST /auth/contact/
    Body: { "name": "...", "email": "...", "message": "..." }
    Public endpoint for support queries from SupportPage.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        email = (request.data.get('email') or '').strip()
        message = (request.data.get('message') or request.data.get('msg') or '').strip()

        if not name or not email or not message:
            return Response({'detail': 'Name, email, and message are required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            _send_support_email(name, email, message)
        except Exception as e:
            print(f"[AlgoMind Support] Error delivering email: {e}")

        return Response({'detail': 'Your message has been received! Our support team will get back to you within 24 hours.'})


class DeleteAccountView(APIView):
    """
    DELETE /auth/delete-account/
    Completely deletes the authenticated user.
    """
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request):
        request.user.delete()
        return Response({'detail': 'Account deleted successfully.'}, status=status.HTTP_204_NO_CONTENT)
