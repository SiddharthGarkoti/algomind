from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ChatMessage
from .serializers import ChatMessageSerializer

User = get_user_model()


class ConversationView(APIView):
    """
    GET  /api/chat/<user_id>/  — fetch messages between me and user_id
    POST /api/chat/<user_id>/  — send a message to user_id
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, user_id):
        try:
            other = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        from users.models import Notification

        msgs_qs = ChatMessage.objects.filter(
            Q(sender=request.user, receiver=other) |
            Q(sender=other, receiver=request.user)
        ).select_related('sender', 'receiver').order_by('created_at')

        # Mark unread messages as read & expire chat notifications from this friend
        msgs_qs.filter(receiver=request.user, read=False).update(read=True)
        Notification.objects.filter(
            recipient=request.user,
            notif_type='message',
            related_id=other.id,
        ).delete()

        # Return latest 200 messages in chronological order
        total = msgs_qs.count()
        msgs = msgs_qs[max(0, total - 200):]
        return Response(ChatMessageSerializer(msgs, many=True).data)

    def post(self, request, user_id):
        try:
            receiver = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        text = (request.data.get('text') or '').strip()
        if not text:
            return Response({'detail': 'Message cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(text) > 2000:
            return Response({'detail': 'Message must be 2000 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        if receiver.id == request.user.id:
            return Response({'detail': 'You cannot message yourself.'}, status=status.HTTP_400_BAD_REQUEST)

        from django.db import transaction
        from django.utils import timezone
        from users.models import Notification

        with transaction.atomic():
            msg = ChatMessage.objects.create(sender=request.user, receiver=receiver, text=text)

            # Create or refresh the bell notification for this sender so the latest preview shows
            preview = text if len(text) <= 60 else text[:57] + '...'
            existing = Notification.objects.filter(
                recipient=receiver,
                notif_type='message',
                related_id=request.user.id,
            ).order_by('-created_at').first()
            if existing:
                existing.title = f'New message from {request.user.username}'
                existing.body = preview
                existing.read = False
                existing.avatar_text = request.user.username[:2].upper()
                existing.created_at = timezone.now()
                existing.save(update_fields=['title', 'body', 'read', 'avatar_text', 'created_at'])
            else:
                Notification.objects.create(
                    recipient=receiver,
                    notif_type='message',
                    title=f'New message from {request.user.username}',
                    body=preview,
                    related_id=request.user.id,
                    avatar_text=request.user.username[:2].upper(),
                    color='#6366F1',
                )

        return Response(ChatMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class UnreadCountView(APIView):
    """GET /api/chat/unread/ — total unread message count for the current user."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        count = ChatMessage.objects.filter(receiver=request.user, read=False).count()
        return Response({'unread': count})
