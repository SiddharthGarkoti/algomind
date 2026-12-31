"""
Challenges views — Friends Code Party.
"""
import hmac
import secrets
import time
import requests
from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from analytics.models import PlatformProfile
from .models import Party, PartyMember, PartyQuestion, QuestionCompletion, PartyStrikeLog
from .serializers import (
    PartySerializer, CreatePartySerializer, AddQuestionSerializer,
)
from .problem_pool import shuffle_for_party, ALL_TOPIC_NAMES

LEETCODE_GQL = 'https://leetcode.com/graphql'
CF_API       = 'https://codeforces.com/api'
LC_HEADERS   = {
    'Content-Type': 'application/json',
    'Referer': 'https://leetcode.com',
    'User-Agent': 'Mozilla/5.0',
}


# ── helpers ──────────────────────────────────────────────────────────

def _lc_accepted_slugs(handle: str, limit: int = 100) -> set:
    query = 'query($u:String!,$l:Int!){recentAcSubmissionList(username:$u,limit:$l){titleSlug}}'
    try:
        r = requests.post(LEETCODE_GQL, json={'query': query, 'variables': {'u': handle, 'l': limit}},
                          headers=LC_HEADERS, timeout=12)
        subs = r.json().get('data', {}).get('recentAcSubmissionList') or []
        return {s['titleSlug'] for s in subs}
    except Exception:
        return set()


def _cf_accepted_slugs(handle: str, limit: int = 200) -> set:
    try:
        r = requests.get(f'{CF_API}/user.status?handle={handle}&from=1&count={limit}', timeout=15)
        data = r.json()
        if data.get('status') != 'OK':
            return set()
        slugs = set()
        for sub in data['result']:
            if sub.get('verdict') == 'OK':
                p = sub['problem']
                slugs.add(f"{p.get('contestId','')}-{p.get('index','')}")
        return slugs
    except Exception:
        return set()


def _check_lc_solved(handle: str, slug: str, since_ts: float) -> bool:
    query = 'query($u:String!,$l:Int!){recentAcSubmissionList(username:$u,limit:$l){titleSlug timestamp}}'
    try:
        r = requests.post(LEETCODE_GQL, json={'query': query, 'variables': {'u': handle, 'l': 50}},
                          headers=LC_HEADERS, timeout=12)
        subs = r.json().get('data', {}).get('recentAcSubmissionList') or []
        return any(s['titleSlug'] == slug and int(s.get('timestamp', 0)) >= since_ts for s in subs)
    except Exception:
        return False


def _check_cf_solved(handle: str, slug: str, since_ts: float) -> bool:
    try:
        r = requests.get(f'{CF_API}/user.status?handle={handle}&from=1&count=50', timeout=15)
        data = r.json()
        if data.get('status') != 'OK':
            return False
        for sub in data['result']:
            if sub.get('verdict') == 'OK':
                p   = sub['problem']
                key = f"{p.get('contestId','')}-{p.get('index','')}"
                ts  = sub.get('creationTimeSeconds', 0)
                if key == slug and ts >= since_ts:
                    return True
        return False
    except Exception:
        return False


def _get_party_or_404(code):
    try:
        return Party.objects.select_related('host').prefetch_related(
            'members__user',
            'members__user__platform_profiles',
            'members__completions__question',
            'members__strike_logs',
            'questions'
        ).get(code=code.upper()), None
    except Party.DoesNotExist:
        return None, Response({'detail': 'Party not found.'}, status=status.HTTP_404_NOT_FOUND)


def _assign_ranks(party):
    total_q = party.questions.count()
    all_members = list(party.members.select_related('user').prefetch_related('completions').all())
    competitors = [m for m in all_members if not m.is_spectator]
    total = len(competitors)

    ranked = []
    dnf = []
    for m in competitors:
        is_dnf = bool(m.is_disqualified or m.gave_up or (total_q > 0 and m.completed_count < total_q))
        if m.finished_at and not is_dnf:
            ranked.append(m)
        else:
            dnf.append(m)

    ranked.sort(key=lambda m: m.finished_at)
    to_update = []
    current_rank = 1
    for m in ranked:
        if m.rank != current_rank:
            m.rank = current_rank
            to_update.append(m)
        if party.is_ranked:
            m.user.award_contest_win(rank=current_rank, total_participants=total)
        current_rank += 1

    for m in dnf:
        if m.rank is not None:
            m.rank = None
            to_update.append(m)

    if to_update:
        PartyMember.objects.bulk_update(to_update, ['rank'])


# ── Views ─────────────────────────────────────────────────────────────

class CreatePartyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        ser = CreatePartySerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        party = Party.objects.create(
            host=request.user,
            name=d['name'],
            duration_minutes=d['duration_minutes'],
            max_questions=d['max_questions'],
            question_mode=d['question_mode'],
            is_ranked=d.get('is_ranked', False),
            max_strikes=d.get('max_strikes', 3),
            host_spectator=d.get('host_spectator', False),
            match_type=d.get('match_type', 'standard'),
            versus_mode=d.get('versus_mode', 'competitive'),
            versus_topic=d.get('versus_topic', ''),
            versus_selection=d.get('versus_selection', 'topic'),
            versus_q_data=d.get('versus_q_data', {}),
        )
        PartyMember.objects.create(
            party=party,
            user=request.user,
            is_spectator=d.get('host_spectator', False),
        )
        return Response(PartySerializer(party, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


class JoinPartyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        from users.models import Notification
        with transaction.atomic():
            party_row = Party.objects.select_for_update().filter(code=code.upper()).first()
            if not party_row:
                # Expire any stale invite notification for this missing party code
                Notification.objects.filter(
                    recipient=request.user,
                    notif_type__in=['party_invite', 'system'],
                    body__icontains=f'code: {code.upper()}',
                ).delete()
                return Response({'detail': 'Party not found or expired.'}, status=status.HTTP_404_NOT_FOUND)
            # Always expire invite notifications for this party once user attempts to join
            Notification.objects.filter(
                recipient=request.user,
                notif_type='party_invite',
                related_id=party_row.id,
            ).delete()
            Notification.objects.filter(
                recipient=request.user,
                notif_type__in=['party_invite', 'system'],
                body__icontains=f'code: {party_row.code}',
            ).delete()
            existing_member = party_row.members.filter(user=request.user).first()
            is_member = existing_member is not None
            if party_row.status == 'finished':
                return Response({'detail': 'This challenge has already finished.'}, status=400)

            # Block re-joining an active match if user left/forfeited/was DQ'd unless host approves
            if existing_member and (existing_member.is_disqualified or existing_member.gave_up):
                meta = dict(party_row.versus_q_data or {})
                denied = set(meta.get('denied_user_ids') or [])
                if request.user.id in denied:
                    return Response({'detail': 'Readmission denied by host.'}, status=403)
                reqs = list(meta.get('readmission_requests') or [])
                if not any(int(r.get('user_id', -1)) == request.user.id for r in reqs):
                    reqs.append({
                        'user_id': request.user.id,
                        'username': request.user.username,
                        'reason': existing_member.disqualified_reason or ('Left / forfeited' if existing_member.gave_up else 'Disqualified'),
                        'requested_at': timezone.now().isoformat(),
                    })
                    meta['readmission_requests'] = reqs
                    party_row.versus_q_data = meta
                    party_row.save(update_fields=['versus_q_data'])
                return Response(
                    {'detail': 'Readmission required. Request sent to host.', 'readmission_pending': True},
                    status=403,
                )

            if party_row.status != 'waiting' and not is_member:
                return Response({'detail': 'Challenge already started.'}, status=403)
            if party_row.match_type == 'versus':
                if party_row.members.count() >= 2 and not is_member:
                    return Response({'detail': 'This 1v1 Versus room is already full (2/2 players).'}, status=400)
            _, created = PartyMember.objects.get_or_create(party=party_row, user=request.user)
        party, _ = _get_party_or_404(code)
        return Response(PartySerializer(party, context={'request': request}).data,
                        status=201 if created else 200)


class PartyDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.is_expired and party.status == 'active':
            with transaction.atomic():
                locked = Party.objects.select_for_update().get(pk=party.pk)
                if locked.status == 'active':
                    locked.status = 'finished'
                    locked.save(update_fields=['status'])
                    _assign_ranks(locked)
            party, _ = _get_party_or_404(code)
        return Response(PartySerializer(party, context={'request': request}).data)


class StartPartyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can start.'}, status=403)
        if party.status != 'waiting':
            return Response({'detail': 'Party cannot be started.'}, status=400)
        if party.match_type == 'versus':
            if party.members.count() < 2:
                return Response({'detail': '1v1 Versus requires 2 players. Invite an opponent first.'}, status=400)
            if not party.versus_q_data:
                return Response({'detail': 'No question configured for this Versus match.'}, status=400)
        else:
            if party.questions.count() == 0:
                return Response({'detail': 'Add at least one question before starting.'}, status=400)
        if party.duration_minutes <= 0:
            return Response({'detail': 'Duration must be at least 1 minute.'}, status=400)
        if party.max_questions <= 0:
            return Response({'detail': 'Questions must be at least 1.'}, status=400)
        is_enforced = party.is_ranked or (party.match_type == 'versus' and party.versus_mode == 'competitive')
        if is_enforced and party.max_strikes <= 0:
            return Response({'detail': 'Allowed strikes must be at least 1.'}, status=400)
        now = timezone.now()
        party.status = 'active'
        party.started_at = now
        party.ends_at = now + timezone.timedelta(minutes=party.duration_minutes)
        party.save(update_fields=['status', 'started_at', 'ends_at'])
        # If host chose spectator mode, mark their membership as spectator
        # so they are excluded from leaderboard and don't need to solve problems
        if party.host_spectator:
            try:
                host_member = party.members.get(user=request.user)
                host_member.is_spectator = True
                host_member.finished_at = now   # Exclude from ranking immediately
                host_member.save(update_fields=['is_spectator', 'finished_at'])
            except PartyMember.DoesNotExist:
                pass
        return Response(PartySerializer(party, context={'request': request}).data)


class AddQuestionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can add questions.'}, status=403)
        if party.status != 'waiting':
            return Response({'detail': 'Cannot modify after start.'}, status=400)
        if party.questions.count() >= party.max_questions:
            return Response({'detail': f'Max {party.max_questions} questions.'}, status=400)
        ser = AddQuestionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        q = PartyQuestion.objects.create(
            party=party, title=d['title'], platform=d['platform'],
            url=d['url'], slug=d['slug'], difficulty=d['difficulty'],
            order=party.questions.count(),
        )
        from .serializers import PartyQuestionSerializer
        return Response(PartyQuestionSerializer(q).data, status=201)


class RemoveQuestionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, code, qid):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can remove questions.'}, status=403)
        if party.status != 'waiting':
            return Response({'detail': 'Cannot modify after start.'}, status=400)
        try:
            party.questions.get(id=qid).delete()
        except PartyQuestion.DoesNotExist:
            return Response({'detail': 'Question not found.'}, status=404)
        return Response(status=204)


class ShuffleQuestionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can shuffle.'}, status=403)
        if party.status != 'waiting':
            return Response({'detail': 'Cannot modify after start.'}, status=400)

        solved: set = set()
        for m in party.members.select_related('user'):
            for profile in PlatformProfile.objects.filter(user=m.user):
                if profile.platform_name == 'leetcode' and profile.handle:
                    solved.update(_lc_accepted_slugs(profile.handle))
                elif profile.platform_name == 'codeforces' and profile.handle:
                    solved.update(_cf_accepted_slugs(profile.handle))

        chosen = shuffle_for_party(solved, count=party.max_questions)
        party.questions.all().delete()
        for i, (title, slug, platform, url, diff) in enumerate(chosen):
            PartyQuestion.objects.create(
                party=party, title=title, slug=slug,
                platform=platform, url=url, difficulty=diff, order=i,
            )
        return Response(PartySerializer(party, context={'request': request}).data)


class CheckCompletionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code, qid):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.status != 'active':
            return Response({'detail': 'Party not active.'}, status=400)
        try:
            question = party.questions.get(id=qid)
            member   = party.members.get(user=request.user)
        except (PartyQuestion.DoesNotExist, PartyMember.DoesNotExist):
            return Response({'detail': 'Not found.'}, status=404)

        if QuestionCompletion.objects.filter(member=member, question=question, verified=True).exists():
            return Response({'verified': True, 'already_done': True})

        since_ts = party.started_at.timestamp() if party.started_at else 0
        verified = False
        profile = PlatformProfile.objects.filter(user=request.user, platform_name=question.platform).first()
        if profile and profile.handle:
            if question.platform == 'leetcode':
                verified = _check_lc_solved(profile.handle, question.slug, since_ts)
            elif question.platform == 'codeforces':
                verified = _check_cf_solved(profile.handle, question.slug, since_ts)

        if verified:
            # Evaluate privacy-safe host-review flags (NO key values stored; does NOT auto-ban/increment strikes)
            telemetry = request.data.get('telemetry')
            review_notes = []
            if party.is_ranked or party.match_type == 'standard':
                if not isinstance(telemetry, dict) or not telemetry.get('openedAt'):
                    review_notes.append('Flag: Solved externally (not opened in monitored tab)')
                else:
                    was_solved = bool(telemetry.get('wasAlreadySolved', False))
                    opened_ms = float(telemetry.get('openedAt') or 0)
                    solve_secs = max(0, int((time.time() * 1000 - opened_ms) / 1000)) if opened_ms > 0 else 0
                    typing_cnt = int(telemetry.get('typingCount') or 0)
                    paste_cnt = int(telemetry.get('pasteCount') or 0)
                    if was_solved:
                        review_notes.append(f'Note: Previously solved tick detected ({solve_secs}s)')
                    else:
                        if solve_secs < 20:
                            review_notes.append(f'Flag: Fast solve ({solve_secs}s without prior solved tick)')
                        if typing_cnt == 0 and paste_cnt == 0:
                            review_notes.append('Flag: No typing or paste activity recorded')
                        elif paste_cnt > 0 and typing_cnt < 10:
                            review_notes.append(f'Flag: Paste-heavy submit ({paste_cnt} pastes, {typing_cnt} edits)')

                if party.is_ranked and party.started_at and (timezone.now() - party.started_at).total_seconds() > 20:
                    from django.core.cache import cache
                    if not cache.get(f'algomind_pulse_ext_verified_{party.code}_{request.user.id}'):
                        review_notes.append('Flag: Unverified or missing extension heartbeat on submit')

            with transaction.atomic():
                _, created = QuestionCompletion.objects.get_or_create(
                    member=member, question=question, defaults={'verified': True}
                )
                if created:
                    request.user.award_question_rating(question.difficulty, from_platform=True)
                    for note in review_notes:
                        PartyStrikeLog.objects.create(
                            party=party,
                            member=member,
                            strike_number=member.strikes,
                            reason=note[:250],
                        )
                done = member.completions.filter(verified=True).count()
                if done >= party.questions.count() and not member.finished_at:
                    member.finished_at = timezone.now()
                    member.save(update_fields=['finished_at'])
                    _assign_ranks(party)

            return Response({'verified': True, 'already_done': False, 'flags': review_notes})

        return Response({'verified': verified, 'already_done': False})


class LeavePartyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id == request.user.id:
            return Response({'detail': 'Host cannot leave. Delete the party instead.'}, status=400)
        PartyMember.objects.filter(party=party, user=request.user).delete()
        return Response(status=204)


class MyPartiesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        memberships = PartyMember.objects.filter(user=request.user).select_related(
            'party__host').order_by('-party__created_at')[:10]
        parties = [m.party for m in memberships]
        return Response(PartySerializer(parties, many=True, context={'request': request}).data)


class EndPartyView(APIView):
    """Host can force-end the party."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can end the party.'}, status=403)
        if party.status == 'finished':
            return Response({'detail': 'Party already finished.'}, status=400)
        party.status = 'finished'
        party.save(update_fields=['status'])
        _assign_ranks(party)
        party, _ = _get_party_or_404(code)
        return Response(PartySerializer(party, context={'request': request}).data)


class ForfeitPartyView(APIView):
    """Participant leaves/forfeits mid-challenge (marked DNF with rank=None, requires host readmission)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.status != 'active':
            return Response({'detail': 'Party is not active.'}, status=400)
        try:
            member = party.members.get(user=request.user)
        except PartyMember.DoesNotExist:
            return Response({'detail': 'Not a member.'}, status=404)
        member.gave_up = True
        member.rank = None
        if not member.finished_at:
            member.finished_at = timezone.now()
        reason = str(request.data.get('reason') or 'Left challenge')[:240]
        if not member.disqualified_reason:
            member.disqualified_reason = reason
        member.save(update_fields=['gave_up', 'rank', 'finished_at', 'disqualified_reason'])
        _assign_ranks(party)
        return Response({'detail': 'Left challenge (DNF).'})


class KickMemberView(APIView):
    """Host can kick a participant."""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, code, member_id):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can kick members.'}, status=403)
        try:
            member = party.members.get(id=member_id)
        except PartyMember.DoesNotExist:
            return Response({'detail': 'Member not found.'}, status=404)
        if member.user_id == party.host_id:
            return Response({'detail': 'Cannot kick yourself.'}, status=400)
        member.delete()
        return Response(status=204)


class RenamePartyView(APIView):
    """Host can rename the party or update configuration (duration, strikes) before start."""
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can modify settings.'}, status=403)
        if party.status != 'waiting':
            return Response({'detail': 'Cannot modify after start.'}, status=400)

        update_fields = []
        if 'name' in request.data:
            name = str(request.data['name']).strip()
            if name:
                party.name = name[:100]
                update_fields.append('name')
        if 'duration_minutes' in request.data:
            try:
                dur = int(request.data['duration_minutes'])
            except (TypeError, ValueError):
                return Response({'detail': 'Duration must be an integer.'}, status=400)
            if dur < 1 or dur > 360:
                return Response({'detail': 'Duration must be between 1 and 360 minutes.'}, status=400)
            party.duration_minutes = dur
            update_fields.append('duration_minutes')
        if 'max_strikes' in request.data:
            try:
                ms = int(request.data['max_strikes'])
            except (TypeError, ValueError):
                return Response({'detail': 'Max strikes must be an integer.'}, status=400)
            is_enforced = party.is_ranked or (party.match_type == 'versus' and party.versus_mode == 'competitive')
            min_ms = 1 if is_enforced else 0
            if ms < min_ms or ms > 20:
                return Response({'detail': f'Max strikes must be between {min_ms} and 20.'}, status=400)
            party.max_strikes = ms
            update_fields.append('max_strikes')
        if 'versus_q_data' in request.data:
            party.versus_q_data = request.data['versus_q_data']
            update_fields.append('versus_q_data')
        if 'versus_mode' in request.data:
            party.versus_mode = str(request.data['versus_mode'])
            update_fields.append('versus_mode')
        if 'versus_topic' in request.data:
            party.versus_topic = str(request.data['versus_topic'])
            update_fields.append('versus_topic')
        if 'versus_selection' in request.data:
            party.versus_selection = str(request.data['versus_selection'])
            update_fields.append('versus_selection')

        if update_fields:
            party.save(update_fields=update_fields)
        return Response(PartySerializer(party, context={'request': request}).data)


class InviteFriendView(APIView):
    """Host sends an invite notification to a friend."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        from users.models import Notification
        from friends.models import Friendship
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can invite.'}, status=403)
        receiver_id = request.data.get('receiver_id')
        if not receiver_id:
            return Response({'detail': 'receiver_id required.'}, status=400)
        User = party.host.__class__
        try:
            receiver = User.objects.get(id=receiver_id)
        except User.DoesNotExist:
            return Response({'detail': 'User not found.'}, status=404)
        # Create or refresh invite notification (avoid duplicate unread spam for same party)
        join_url = f"/challenges?join={party.code}"
        Notification.objects.filter(
            recipient=receiver,
            notif_type='party_invite',
            related_id=party.id,
        ).delete()
        Notification.objects.create(
            recipient=receiver,
            notif_type='party_invite',
            title=f'{request.user.username} invited you to {party.name}',
            body=f'{request.user.username} invited you to join room code: {party.code}',
            related_id=party.id,
            avatar_text=request.user.username[:2].upper(),
            color='#7C3AED' if party.match_type == 'versus' else '#6366F1',
        )
        return Response({'detail': 'Invite sent.', 'join_url': join_url})


_CF_PROBLEMS_CACHE = {'timestamp': 0, 'data': {}}

def _get_cf_problems_map():
    import time
    now = time.time()
    # Cache for 2 hours
    if _CF_PROBLEMS_CACHE['data'] and (now - _CF_PROBLEMS_CACHE['timestamp']) < 7200:
        return _CF_PROBLEMS_CACHE['data']
    try:
        r = requests.get('https://codeforces.com/api/problemset.problems', timeout=15)
        if r.status_code == 200:
            res = r.json()
            if res.get('status') == 'OK':
                pmap = {}
                for p in res.get('result', {}).get('problems', []):
                    c_id = str(p.get('contestId', ''))
                    idx = str(p.get('index', '')).upper()
                    key = f"{c_id}{idx}".lower()
                    dash_key = f"{c_id}-{idx}".lower()
                    pmap[key] = p
                    pmap[dash_key] = p
                _CF_PROBLEMS_CACHE['data'] = pmap
                _CF_PROBLEMS_CACHE['timestamp'] = now
                return pmap
    except Exception:
        pass
    return _CF_PROBLEMS_CACHE.get('data', {})


class LeetCodeProblemLookupView(APIView):
    """Given a LeetCode problem number or slug, fetch title/slug/difficulty via GraphQL."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, number):
        query = '''
        query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
          problemsetQuestionList: questionList(
            categorySlug: $categorySlug
            limit: $limit
            skip: $skip
            filters: $filters
          ) {
            questions: data {
              frontendQuestionId: questionFrontendId
              title
              titleSlug
              difficulty
            }
          }
        }'''
        try:
            r = requests.post(
                LEETCODE_GQL,
                json={
                    'query': query,
                    'variables': {
                        'categorySlug': '',
                        'skip': 0,
                        'limit': 50,
                        'filters': {'searchKeywords': str(number)}
                    }
                },
                headers=LC_HEADERS, timeout=12,
            )
            questions = r.json().get('data', {}).get('problemsetQuestionList', {}).get('questions', [])
            target_str = str(number).strip()
            # 1. Exact match on frontendQuestionId
            for q in questions:
                if str(q.get('frontendQuestionId')).strip() == target_str:
                    slug = q['titleSlug']
                    diff = q['difficulty'].lower()
                    return Response({
                        'title': q['title'],
                        'slug': slug,
                        'difficulty': diff,
                        'url': f'https://leetcode.com/problems/{slug}/',
                        'platform': 'leetcode',
                        'frontend_id': q.get('frontendQuestionId'),
                    })
            # 2. Match on titleSlug
            for q in questions:
                if q.get('titleSlug') == target_str.lower():
                    diff = q['difficulty'].lower()
                    return Response({
                        'title': q['title'],
                        'slug': q['titleSlug'],
                        'difficulty': diff,
                        'url': f'https://leetcode.com/problems/{q["titleSlug"]}/',
                        'platform': 'leetcode',
                        'frontend_id': q.get('frontendQuestionId'),
                    })
            # 3. If only one question returned, return it
            if len(questions) == 1:
                q = questions[0]
                diff = q['difficulty'].lower()
                return Response({
                    'title': q['title'],
                    'slug': q['titleSlug'],
                    'difficulty': diff,
                    'url': f'https://leetcode.com/problems/{q["titleSlug"]}/',
                    'platform': 'leetcode',
                    'frontend_id': q.get('frontendQuestionId'),
                })
            return Response({'detail': f'Problem #{number} not found.'}, status=404)
        except Exception as e:
            return Response({'detail': f'LeetCode API error: {e}'}, status=502)


class CodeforcesProblemLookupView(APIView):
    """Given a Codeforces problem query (e.g. '158A', '158-A', '4A', or URL), fetch metadata."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, query):
        q = str(query).strip()
        import re
        url_match = re.search(r'codeforces\.com/(?:problemset/problem|contest)/(\d+)/(?:problem/)?([A-Za-z0-9]+)', q)
        if url_match:
            contest_id = url_match.group(1)
            index = url_match.group(2).upper()
        else:
            match = re.match(r'^(\d+)[-_]?([A-Za-z0-9]+)$', q)
            if not match:
                return Response({'detail': 'Invalid Codeforces problem format. Use e.g. 158A or problem URL.'}, status=400)
            contest_id = match.group(1)
            index = match.group(2).upper()

        pmap = _get_cf_problems_map()
        lookup_key = f"{contest_id}{index}".lower()
        prob = pmap.get(lookup_key)

        if prob:
            name = prob.get('name', f'Problem {contest_id}{index}')
            rating = prob.get('rating')
            if rating is None:
                diff = 'medium'
            elif rating < 1400:
                diff = 'easy'
            elif rating < 1900:
                diff = 'medium'
            else:
                diff = 'hard'

            slug = f"{contest_id}-{index}"
            return Response({
                'title': f"{contest_id}{index} - {name}",
                'slug': slug,
                'difficulty': diff,
                'url': f"https://codeforces.com/problemset/problem/{contest_id}/{index}",
                'platform': 'codeforces',
                'rating': rating,
            })

        return Response({
            'title': f"Codeforces {contest_id}{index}",
            'slug': f"{contest_id}-{index}",
            'difficulty': 'medium',
            'url': f"https://codeforces.com/problemset/problem/{contest_id}/{index}",
            'platform': 'codeforces',
        })


class TopicListView(APIView):
    """Returns the list of all selectable topics for shuffle filter."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({'topics': ALL_TOPIC_NAMES})


class ShuffleWithFilterView(APIView):
    """AI shuffle with topic + difficulty filters."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.host_id != request.user.id:
            return Response({'detail': 'Only the host can shuffle.'}, status=403)
        if party.status != 'waiting':
            return Response({'detail': 'Cannot modify after start.'}, status=400)

        topics      = request.data.get('topics', [])       # list of topic slugs
        difficulties = request.data.get('difficulties', []) # list: easy/medium/hard

        solved: set = set()
        for m in party.members.select_related('user'):
            for profile in PlatformProfile.objects.filter(user=m.user):
                if profile.platform_name == 'leetcode' and profile.handle:
                    solved.update(_lc_accepted_slugs(profile.handle))
                elif profile.platform_name == 'codeforces' and profile.handle:
                    solved.update(_cf_accepted_slugs(profile.handle))

        chosen = shuffle_for_party(
            solved, count=party.max_questions,
            topics=topics or None,
            difficulties=difficulties or None,
        )
        party.questions.all().delete()
        for i, (title, slug, platform, url, diff) in enumerate(chosen):
            PartyQuestion.objects.create(
                party=party, title=title, slug=slug,
                platform=platform, url=url, difficulty=diff, order=i,
            )
        return Response(PartySerializer(party, context={'request': request}).data)


class ReportStrikeView(APIView):
    """
    POST /challenges/party/<code>/strike/
    Body: { "reason": "..." }

    Called by the frontend when the extension reports a violation.
    Persists the strike count and reason to DB. Auto-disqualifies when strikes >= party.max_strikes.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err
        if party.status != 'active':
            return Response({'detail': 'Party is not active.'}, status=400)
        is_enforced = party.is_ranked or (party.match_type == 'versus' and party.versus_mode == 'competitive')
        if not is_enforced:
            return Response({'detail': 'Strike reporting only for ranked or competitive 1v1 matches.'}, status=400)

        try:
            member = party.members.get(user=request.user)
        except PartyMember.DoesNotExist:
            return Response({'detail': 'Not a member.'}, status=404)

        if member.finished_at:
            return Response({'detail': 'Already finished.'}, status=400)

        max_allowed = party.max_strikes if party.max_strikes > 0 else 3
        reason = str(request.data.get('reason', 'Fair play violation'))[:240]

        # Increment strikes in DB — cap at max_allowed to prevent race conditions
        member.strikes = min(member.strikes + 1, max_allowed)
        member.save(update_fields=['strikes'])

        # Record strike audit log
        PartyStrikeLog.objects.create(
            party=party,
            member=member,
            strike_number=member.strikes,
            reason=reason
        )

        # Auto-disqualify if threshold reached
        if member.strikes >= max_allowed:
            member.finished_at = timezone.now()
            member.is_disqualified = True
            member.disqualified_reason = f'Strike limit exceeded: {reason}'
            member.save(update_fields=['finished_at', 'is_disqualified', 'disqualified_reason'])
            _assign_ranks(party)
            party, _ = _get_party_or_404(code)
            return Response({
                'strikes': member.strikes,
                'forfeited': True,
                'is_disqualified': True,
                'max_strikes': max_allowed,
                'detail': f'Disqualified: {reason}',
                'party': PartySerializer(party, context={'request': request}).data,
            })

        return Response({
            'strikes': member.strikes,
            'forfeited': False,
            'max_strikes': max_allowed,
            'remaining': max_allowed - member.strikes,
            'party': PartySerializer(party, context={'request': request}).data,
        })


class HostDisqualifyMemberView(APIView):
    """
    POST /challenges/party/<code>/disqualify/
    Body: { "member_id": 123, "reason": "Host moderation" }
    Host makes a participant OUT (same effect as hitting strike limit).
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err

        if party.host_id != request.user.id and not request.user.is_staff:
            return Response({'detail': 'Only the host can disqualify competitors.'}, status=403)

        member_id = request.data.get('member_id')
        if not member_id:
            return Response({'detail': 'member_id is required.'}, status=400)

        try:
            member = party.members.get(id=member_id)
        except PartyMember.DoesNotExist:
            return Response({'detail': 'Member not found.'}, status=404)

        if member.user_id == party.host_id:
            return Response({'detail': 'Cannot disqualify the host.'}, status=400)

        reason = request.data.get('reason', 'Disqualified by host')
        member.is_disqualified = True
        member.disqualified_reason = reason
        member.finished_at = timezone.now()
        member.strikes = party.max_strikes  # Mark strike limit reached
        member.save(update_fields=['is_disqualified', 'disqualified_reason', 'finished_at', 'strikes'])

        PartyStrikeLog.objects.create(
            party=party,
            member=member,
            strike_number=party.max_strikes,
            reason=f"Host Disqualification: {reason}",
        )

        _assign_ranks(party)
        party, _ = _get_party_or_404(code)

        return Response({
            'detail': f'Member {member.user.username} has been disqualified and made OUT.',
            'party': PartySerializer(party, context={'request': request}).data
        })


class HostReadmitMemberView(APIView):
    """
    POST /challenges/party/<code>/readmit/
    Body: { "user_id": 123, "action": "approve" | "deny" }
    Host approves or denies readmission for a player who left or was disqualified.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        with transaction.atomic():
            party = Party.objects.select_for_update().filter(code=code.upper()).first()
            if not party:
                return Response({'detail': 'Party not found.'}, status=status.HTTP_404_NOT_FOUND)
            if party.host_id != request.user.id and not request.user.is_staff:
                return Response({'detail': 'Only the host can manage readmission.'}, status=403)

            try:
                user_id = int(request.data.get('user_id'))
            except (TypeError, ValueError):
                return Response({'detail': 'user_id is required.'}, status=400)
            action = str(request.data.get('action') or 'approve').lower()
            if action not in ('approve', 'deny'):
                return Response({'detail': 'action must be approve or deny.'}, status=400)

            meta = dict(party.versus_q_data or {})
            reqs = [r for r in (meta.get('readmission_requests') or []) if int(r.get('user_id', -1)) != user_id]
            denied = set(meta.get('denied_user_ids') or [])

            if action == 'approve':
                denied.discard(user_id)
                member = party.members.filter(user_id=user_id).first()
                if not member:
                    return Response({'detail': 'Member not found.'}, status=404)
                member.gave_up = False
                member.is_disqualified = False
                member.disqualified_reason = ''
                member.finished_at = None
                member.rank = None
                if party.max_strikes > 0 and member.strikes >= party.max_strikes:
                    member.strikes = max(0, party.max_strikes - 1)
                member.save(update_fields=['gave_up', 'is_disqualified', 'disqualified_reason', 'finished_at', 'rank', 'strikes'])
                PartyStrikeLog.objects.create(
                    party=party,
                    member=member,
                    strike_number=member.strikes,
                    reason='Note: Readmitted by host',
                )
            else:
                denied.add(user_id)

            meta['readmission_requests'] = reqs
            meta['denied_user_ids'] = sorted(denied)
            party.versus_q_data = meta
            party.save(update_fields=['versus_q_data'])
            _assign_ranks(party)

        party_out, _ = _get_party_or_404(code)
        return Response({'detail': f'Readmission {action}d.', 'party': PartySerializer(party_out, context={'request': request}).data})


class ReportActiveQuestionView(APIView):
    """
    POST /challenges/party/<code>/active-question/
    Body: { "slug": "two-sum", "title": "Two Sum" }
    Tracks which question each participant is actively working on.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        party, err = _get_party_or_404(code)
        if err: return err

        try:
            member = party.members.get(user=request.user)
        except PartyMember.DoesNotExist:
            return Response({'detail': 'Not a member.'}, status=404)

        title = request.data.get('title', '')
        slug = request.data.get('slug', '')
        if title:
            member.current_question_title = title[:300]
        if slug:
            member.current_question_slug = slug[:300]
        member.save(update_fields=['current_question_title', 'current_question_slug'])

        return Response({'status': 'ok'})


class ExtensionPulseView(APIView):
    """
    POST /challenges/party/<code>/pulse/

    Authenticated heartbeat sent directly from the official AlgoMind FP
    extension service worker (externally_connectable + rotating nonce).
    Rejects spoofed chrome-extension:// origins and mismatched extension IDs.
    """
    permission_classes = [permissions.IsAuthenticated]

    PULSE_TTL_SECONDS = 15
    NONCE_TTL_SECONDS = 30
    OFFICIAL_EXTENSION_ID = 'lfpemlimminiefikoofinbldcjoalbib'
    OFFICIAL_EXTENSION_ORIGIN = f'chrome-extension://{OFFICIAL_EXTENSION_ID}'

    def post(self, request, code):
        from django.conf import settings
        from django.core.cache import cache

        party, err = _get_party_or_404(code)
        if err: return err

        if party.status != 'active':
            return Response({'alive': False})

        try:
            member = party.members.get(user=request.user)
        except PartyMember.DoesNotExist:
            return Response({'detail': 'Not a member.'}, status=404)

        if member.finished_at:
            return Response({'alive': False})

        origin = str(request.META.get('HTTP_ORIGIN') or '').strip()
        ext_id = str(request.data.get('extension_id') or '').strip()
        client_nonce = str(request.data.get('nonce') or '').strip()

        # Block any spoofed / cloned chrome-extension:// origin or fake extension ID
        if not settings.DEBUG:
            if origin.startswith('chrome-extension://') and origin != self.OFFICIAL_EXTENSION_ORIGIN:
                return Response({'alive': False, 'reason': 'unverified_extension'}, status=403)
            if ext_id and ext_id != self.OFFICIAL_EXTENSION_ID:
                return Response({'alive': False, 'reason': 'unverified_extension'}, status=403)

        is_official_ext = (origin == self.OFFICIAL_EXTENSION_ORIGIN) or (ext_id == self.OFFICIAL_EXTENSION_ID)

        nonce_key = f'algomind_pulse_nonce_{party.code}_{request.user.id}'
        expected_nonce = cache.get(nonce_key)
        if expected_nonce and client_nonce and not hmac.compare_digest(expected_nonce, client_nonce):
            return Response({'alive': False, 'reason': 'invalid_nonce'}, status=409)

        next_nonce = secrets.token_urlsafe(16)
        cache.set(nonce_key, next_nonce, timeout=self.NONCE_TTL_SECONDS)

        cache_key = f'algomind_pulse_{party.code}_{request.user.id}'
        cache.set(cache_key, timezone.now().isoformat(), timeout=self.PULSE_TTL_SECONDS)

        verified_key = f'algomind_pulse_ext_verified_{party.code}_{request.user.id}'
        if is_official_ext:
            cache.set(verified_key, True, timeout=self.PULSE_TTL_SECONDS)

        return Response({
            'alive': True,
            'nonce': next_nonce,
            'verified_extension': bool(is_official_ext),
        })

    def get(self, request, code):
        """
        GET /challenges/party/<code>/pulse/
        Host-only liveness & verified-extension status per active member.
        """
        from django.core.cache import cache

        party, err = _get_party_or_404(code)
        if err: return err

        if party.host != request.user:
            return Response({'detail': 'Forbidden'}, status=403)

        results = []
        for member in party.members.filter(finished_at__isnull=True):
            cache_key = f'algomind_pulse_{party.code}_{member.user_id}'
            verified_key = f'algomind_pulse_ext_verified_{party.code}_{member.user_id}'
            last = cache.get(cache_key)
            results.append({
                'username': member.user.username,
                'is_alive': last is not None,
                'ext_verified': bool(cache.get(verified_key)),
                'last_pulse': last,
            })

        return Response({'members': results})


class VersusSubmitView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        passed = request.data.get('passed', False)
        if not passed:
            return Response({'detail': 'Solution did not pass all test cases.'}, status=400)

        req_idx = request.data.get('question_index', None)

        with transaction.atomic():
            party = Party.objects.select_for_update().filter(code=code.upper()).first()
            if not party:
                return Response({'detail': 'Party not found.'}, status=status.HTTP_404_NOT_FOUND)
            if party.status != 'active':
                return Response({'detail': 'Match is not active.'}, status=400)
            try:
                member = party.members.select_for_update().get(user=request.user)
            except PartyMember.DoesNotExist:
                return Response({'detail': 'You are not in this match.'}, status=403)

            now = timezone.now()
            q_data = dict(party.versus_q_data or {})
            q_list = q_data.get('questions_list')
            if not isinstance(q_list, list) or len(q_list) == 0:
                q_list = [q_data] if q_data else [{}]
            total_qs = len(q_list)

            progress = dict(q_data.get('progress') or {})
            uid_key = str(request.user.id)
            solved_idx = int(progress.get(uid_key, 0))
            username_key = str(request.user.username)
            if username_key in progress and uid_key not in progress:
                solved_idx = int(progress[username_key])

            # Guard against duplicate submit clicks for the same question index
            if req_idx is not None:
                try:
                    if int(req_idx) != solved_idx:
                        party_out, _ = _get_party_or_404(code)
                        return Response(PartySerializer(party_out, context={'request': request}).data)
                except (TypeError, ValueError):
                    pass

            if not member.finished_at:
                solved_idx = min(total_qs, solved_idx + 1)
                progress[uid_key] = solved_idx
                q_data['progress'] = progress
                party.versus_q_data = q_data
                party.save(update_fields=['versus_q_data'])

                if solved_idx < total_qs:
                    nxt = q_list[solved_idx] if isinstance(q_list[solved_idx], dict) else {}
                    member.current_question_slug = str(nxt.get('slug', ''))[:300]
                    member.current_question_title = str(nxt.get('title', ''))[:300]
                    member.save(update_fields=['current_question_slug', 'current_question_title'])
                else:
                    member.finished_at = now
                    has_first = party.members.filter(rank=1).exists()
                    member.rank = 2 if has_first else 1
                    member.save(update_fields=['finished_at', 'rank'])

                    if member.rank == 1 and party.versus_mode == 'competitive':
                        last_q = q_list[-1] if isinstance(q_list[-1], dict) else {}
                        diff = last_q.get('diff', q_data.get('diff', 'medium'))
                        request.user.award_question_rating(diff)

                    # Check if all competitors finished
                    all_done = not party.members.filter(finished_at__isnull=True, is_spectator=False).exists()
                    if all_done:
                        party.status = 'finished'
                        party.save(update_fields=['status'])

        party, _ = _get_party_or_404(code)
        return Response(PartySerializer(party, context={'request': request}).data)


class VersusHintFoulView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        try:
            hint_idx = int(request.data.get('hint_index', 0))
            penalty = int(request.data.get('penalty_seconds', 180))
        except (TypeError, ValueError):
            return Response({'detail': 'hint_index and penalty_seconds must be integers.'}, status=400)

        if hint_idx < 0 or penalty < 0 or penalty > 3600:
            return Response({'detail': 'Invalid hint_index or penalty_seconds range.'}, status=400)

        with transaction.atomic():
            party = Party.objects.select_for_update().filter(code=code.upper()).first()
            if not party:
                return Response({'detail': 'Party not found.'}, status=status.HTTP_404_NOT_FOUND)
            if party.status != 'active':
                return Response({'detail': 'Match is not active.'}, status=400)
            try:
                member = party.members.select_for_update().get(user=request.user)
            except PartyMember.DoesNotExist:
                return Response({'detail': 'Not a member.'}, status=403)

            member.hints_used += 1
            member.hint_fouls_seconds += penalty
            member.save(update_fields=['hints_used', 'hint_fouls_seconds'])

            PartyStrikeLog.objects.create(
                party=party,
                member=member,
                strike_number=member.hints_used,
                reason=f'Hint #{hint_idx + 1} taken (+{penalty // 60}m time penalty)'
            )

        party, _ = _get_party_or_404(code)
        return Response(PartySerializer(party, context={'request': request}).data)


class VersusGiveUpView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, code):
        with transaction.atomic():
            party = Party.objects.select_for_update().filter(code=code.upper()).first()
            if not party:
                return Response({'detail': 'Party not found.'}, status=status.HTTP_404_NOT_FOUND)
            if party.status != 'active':
                return Response({'detail': 'Match is not active.'}, status=400)
            try:
                member = party.members.select_for_update().get(user=request.user)
            except PartyMember.DoesNotExist:
                return Response({'detail': 'Not a member.'}, status=403)

            if not member.finished_at:
                now = timezone.now()
                member.gave_up = True
                member.finished_at = now
                member.rank = None
                member.save(update_fields=['gave_up', 'finished_at', 'rank'])

                # Opponent gets rank 1 if they haven't finished
                opponents = party.members.exclude(id=member.id)
                for opp in opponents:
                    if not opp.rank:
                        opp.rank = 1
                        opp.save(update_fields=['rank'])

                party.status = 'finished'
                party.save(update_fields=['status'])

        party, _ = _get_party_or_404(code)
        return Response(PartySerializer(party, context={'request': request}).data)


