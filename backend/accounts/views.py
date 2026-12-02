from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404

from .models import UserProfile
from .serializers import (
    CreateEmployeeSerializer, LoginSerializer, ResetPasswordSerializer,
    UpdateUserSerializer, UserSerializer,
)


def user_payload(user):
    return {
        'username': user.username,
        'name': user.get_full_name() or user.username,
        'email': user.email,
        'role': user.profile.role if hasattr(user, 'profile') else None,
    }


class LoginView(APIView):

    permission_classes = [AllowAny]
    authentication_classes = []  # a stale/expired token must not block signing in again
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request):

        serializer = LoginSerializer(
            data=request.data,
            context={'request': request}
        )
        # Failures go through the shared exception handler: {success, message, errors}.
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data['user']

        refresh = RefreshToken.for_user(user)

        return Response({
            'success': True,
            'message': 'Login successful',
            **user_payload(user),
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        }, status=status.HTTP_200_OK)


class MeView(APIView):
    """The signed-in user. Lets the frontend confirm a stored session is still valid."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(user_payload(request.user))


class IsAdminRole(BasePermission):
    """Only accounts whose profile role is Admin."""

    message = 'Only Admin can manage users.'

    def has_permission(self, request, view):
        profile = getattr(request.user, 'profile', None)
        return bool(profile and profile.role == UserProfile.Role.ADMIN)


class UsersView(APIView):
    """User management for admins: list every account, create Employee accounts."""

    permission_classes = [IsAuthenticated, IsAdminRole]

    def get(self, request):
        users = User.objects.select_related('profile').order_by('-date_joined', '-id')
        return Response(UserSerializer(users, many=True).data)

    def post(self, request):
        serializer = CreateEmployeeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            with transaction.atomic():
                user = serializer.save()
        except IntegrityError:  # someone created the same username a moment earlier
            raise ValidationError({'username': ['Username already exists.']})

        return Response({
            'success': True,
            'message': 'Employee created successfully.',
            **UserSerializer(user).data,
        }, status=status.HTTP_201_CREATED)


class UserDetailView(APIView):

    permission_classes = [IsAuthenticated, IsAdminRole]

    def patch(self, request, pk):
        user = get_object_or_404(User.objects.select_related('profile'), pk=pk)
        serializer = UpdateUserSerializer(
            user, data=request.data, partial=True, context={'request': request}
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data)


class ResetPasswordView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    def post(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        serializer = ResetPasswordSerializer(user, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({
            'success': True,
            'message': 'Password has been reset.',
        })


class CreateEmployeeView(UsersView):
    http_method_names = ['post', 'options']
