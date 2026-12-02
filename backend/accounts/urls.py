from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .serializers import RefreshSerializer
from .views import (
    LoginView, MeView, UsersView, UserDetailView, ResetPasswordView, CreateEmployeeView,
)

urlpatterns = [
    path('login/', LoginView.as_view(), name='login'),

    # Exchanges a refresh token for a new access token: {"refresh": "..."} -> {"access": "..."}
    path('token/refresh/', TokenRefreshView.as_view(serializer_class=RefreshSerializer), name='token-refresh'),

    path('me/', MeView.as_view(), name='me'),

    # Admin only: GET lists every account, POST creates an Employee account.
    path('users/', UsersView.as_view(), name='users'),

    # Admin only: PATCH edits name/email or sets is_active (deactivate / reactivate).
    path('users/<int:pk>/', UserDetailView.as_view(), name='user-detail'),

    # Admin only: POST {"password": "..."} sets a new password and ends the user's sessions.
    path(
        'users/<int:pk>/reset-password/',
        ResetPasswordView.as_view(),
        name='user-reset-password'
    ),

    path(
        'employees/create/',
        CreateEmployeeView.as_view(),
        name='create-employee'
    ),
]
