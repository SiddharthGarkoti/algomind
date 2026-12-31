from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import FriendRequest, Friendship
from .serializers import FriendRequestSerializer, SendRequestSerializer, FriendshipSerializer

User = get_user_model()


def _invalidate_friends_cache(*user_ids):
    try:
        from django.core.cache import cache
        keys = []
        for uid in user_ids:
            if uid:
                keys.extend([
                    f'friends_list:{uid}',
                    f'friends_requests:{uid}',
                    f'friends_online:{uid}',
                    f'ai_insight_notif:{uid}',
                ])
        if keys:
            cache.delete_many(keys)
    except Exception:
        pass


class SendFriendRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = SendRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        receiver_id = serializer.validated_data['receiver_id']

        if receiver_id == request.user.id:
            return Response({'detail': 'You cannot send a request to yourself.'},
                            status=status.HTTP_400_BAD_REQUEST)

        receiver = User.objects.get(id=receiver_id)

        # Check for existing friendship
        already_friends = Friendship.objects.filter(
            Q(user1=request.user, user2=receiver) |
            Q(user1=receiver,     user2=request.user)
        ).exists()
        if already_friends:
            return Response({'detail': 'You are already friends.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check for duplicate/pending request
        if FriendRequest.objects.filter(sender=request.user, receiver=receiver, status='pending').exists():
            return Response({'detail': 'Friend request already sent.'}, status=status.HTTP_400_BAD_REQUEST)

        # Auto-accept if the receiver had already sent one to us
        with transaction.atomic():
            reverse = FriendRequest.objects.filter(sender=receiver, receiver=request.user, status='pending').first()
            if reverse:
                reverse.status = 'accepted'
                reverse.save(update_fields=['status'])
                u1, u2 = sorted([request.user.id, receiver.id])
                Friendship.objects.get_or_create(user1_id=u1, user2_id=u2)
                _invalidate_friends_cache(request.user.id, receiver.id)
                return Response({'detail': 'Friend request auto-accepted — you are now friends!'})

            friend_request = FriendRequest.objects.create(sender=request.user, receiver=receiver)
        _invalidate_friends_cache(request.user.id, receiver.id)
        return Response(FriendRequestSerializer(friend_request).data, status=status.HTTP_201_CREATED)


class AcceptFriendRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            try:
                freq = FriendRequest.objects.select_for_update().get(
                    id=pk, receiver=request.user, status='pending'
                )
            except FriendRequest.DoesNotExist:
                return Response({'detail': 'Request not found or already handled.'}, status=status.HTTP_404_NOT_FOUND)

            freq.status = 'accepted'
            freq.save(update_fields=['status'])

            u1, u2 = sorted([freq.sender.id, freq.receiver.id])
            Friendship.objects.get_or_create(user1_id=u1, user2_id=u2)
        _invalidate_friends_cache(freq.sender.id, freq.receiver.id)

        return Response({'detail': 'Friend request accepted.'})


class RejectFriendRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            freq = FriendRequest.objects.get(id=pk, receiver=request.user, status='pending')
        except FriendRequest.DoesNotExist:
            return Response({'detail': 'Request not found or already handled.'}, status=status.HTTP_404_NOT_FOUND)

        freq.status = 'rejected'
        freq.save()
        _invalidate_friends_cache(freq.sender.id, freq.receiver.id)
        return Response({'detail': 'Friend request rejected.'})


class PendingRequestsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        cache_key = f'friends_requests:{request.user.id}'
        try:
            cached = cache.get(cache_key)
            if cached is not None:
                return Response(cached)
        except Exception:
            pass
        qs = FriendRequest.objects.filter(receiver=request.user, status='pending').select_related('sender', 'receiver')
        data = FriendRequestSerializer(qs, many=True).data
        try:
            cache.set(cache_key, data, timeout=60)
        except Exception:
            pass
        return Response(data)


class FriendsListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.core.cache import cache
        cache_key = f'friends_list:{request.user.id}'
        try:
            cached = cache.get(cache_key)
            if cached is not None:
                return Response(cached)
        except Exception:
            pass
        qs = Friendship.objects.filter(
            Q(user1=request.user) | Q(user2=request.user)
        ).select_related('user1', 'user2')
        data = FriendshipSerializer(qs, many=True, context={'request': request}).data
        try:
            cache.set(cache_key, data, timeout=120)
        except Exception:
            pass
        return Response(data)


class RemoveFriendView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, user_id):
        deleted, _ = Friendship.objects.filter(
            Q(user1=request.user, user2_id=user_id) |
            Q(user1_id=user_id,   user2=request.user)
        ).delete()
        if deleted:
            _invalidate_friends_cache(request.user.id, user_id)
            return Response({'detail': 'Friend removed.'})
        return Response({'detail': 'Friendship not found.'}, status=status.HTTP_404_NOT_FOUND)
