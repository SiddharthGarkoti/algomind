from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Count

from .models import CommunityPost, PostLike, PostComment
from .serializers import CommunityPostSerializer, CreatePostSerializer, PostCommentSerializer


class IsAdminUser(permissions.BasePermission):
    """Allow only users with is_admin=True or Django superusers."""
    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.is_admin or request.user.is_staff or request.user.is_superuser)
        )


class PostListView(generics.ListAPIView):
    """GET /api/community/posts/ — anyone can read posts."""
    serializer_class   = CommunityPostSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = CommunityPost.objects.select_related('author').prefetch_related('comments').annotate(
            likes_count=Count('likes', distinct=True)
        )
        post_type = self.request.query_params.get('type')
        if post_type:
            qs = qs.filter(post_type=post_type)
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['request'] = self.request
        return ctx


class CreatePostView(generics.CreateAPIView):
    """POST /api/community/posts/create/ — only admins can post."""
    serializer_class   = CreatePostSerializer
    permission_classes = [IsAdminUser]

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class LikePostView(APIView):
    """POST /api/community/posts/<pk>/like/ — toggle like."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            post = CommunityPost.objects.get(pk=pk)
        except CommunityPost.DoesNotExist:
            return Response({'detail': 'Post not found.'}, status=status.HTTP_404_NOT_FOUND)

        like, created = PostLike.objects.get_or_create(post=post, user=request.user)
        if not created:
            like.delete()
            return Response({'liked': False, 'like_count': post.like_count})
        return Response({'liked': True, 'like_count': post.like_count})


class PostCommentListCreateView(APIView):
    """
    GET  /api/community/posts/<pk>/comments/ — anyone can list comments
    POST /api/community/posts/<pk>/comments/ — authenticated users can comment
    """
    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get(self, request, pk):
        try:
            post = CommunityPost.objects.get(pk=pk)
        except CommunityPost.DoesNotExist:
            return Response({'detail': 'Post not found.'}, status=status.HTTP_404_NOT_FOUND)

        comments = post.comments.select_related('author').all()
        serializer = PostCommentSerializer(comments, many=True, context={'request': request})
        return Response(serializer.data)

    def post(self, request, pk):
        try:
            post = CommunityPost.objects.get(pk=pk)
        except CommunityPost.DoesNotExist:
            return Response({'detail': 'Post not found.'}, status=status.HTTP_404_NOT_FOUND)

        body = (request.data.get('body') or '').strip()
        if not body:
            return Response({'detail': 'Comment body cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(body) > 2000:
            return Response({'detail': 'Comment body must be 2000 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        comment = PostComment.objects.create(
            post=post,
            author=request.user,
            body=body,
        )
        serializer = PostCommentSerializer(comment, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)
