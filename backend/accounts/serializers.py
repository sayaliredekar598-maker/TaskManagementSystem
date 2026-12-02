from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.utils import get_md5_hash_password


class LoginSerializer(serializers.Serializer):

    username = serializers.CharField(
        error_messages={
            'required': 'Username is required.',
            'blank': 'Username is required.',
        }
    )
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        error_messages={
            'required': 'Password is required.',
            'blank': 'Password is required.',
        }
    )
    # Optional: the role always comes from the account itself. A client may still send one
    # (e.g. a separate "Admin login" screen) to insist the account has that role.
    role = serializers.ChoiceField(
        choices=['Admin', 'Employee'],
        required=False
    )

    def validate(self, data):

        # One message for "unknown user", "wrong password" and "inactive account",
        # so the login form never reveals which usernames exist.
        user = authenticate(
            request=self.context.get('request'),
            username=data['username'].strip(),
            password=data['password']
        )

        if not user:
            raise serializers.ValidationError(
                "Invalid username or password."
            )

        if not hasattr(user, 'profile'):
            raise serializers.ValidationError(
                "User role is not assigned."
            )

        if data.get('role') and user.profile.role != data['role']:
            raise serializers.ValidationError(
                "You are not authorized to access this login."
            )

        data['user'] = user
        return data


class UserSerializer(serializers.ModelSerializer):
    """An account as shown on the admin's user management page."""

    name = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'name', 'first_name', 'last_name', 'email',
                  'role', 'is_active', 'date_joined']

    def get_name(self, user):
        return user.get_full_name() or user.username

    def get_role(self, user):
        return user.profile.role if hasattr(user, 'profile') else None


class CreateEmployeeSerializer(serializers.Serializer):

    username = serializers.CharField(
        max_length=150,
        validators=[UnicodeUsernameValidator(
            message='Username may contain only letters, numbers and @ . + - _ characters.'
        )],
        error_messages={
            'required': 'Username is required.',
            'blank': 'Username is required.',
            'max_length': 'Username cannot be longer than 150 characters.',
        }
    )
    email = serializers.EmailField(
        max_length=254,
        error_messages={
            'required': 'Email is required.',
            'blank': 'Email is required.',
            'invalid': 'Enter a valid email address.',
        }
    )
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=128,
        error_messages={
            'required': 'Password is required.',
            'blank': 'Password is required.',
        }
    )
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)

    def validate_username(self, value):
        # Case-insensitive, so "Maya" and "maya" cannot both exist.
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('Username already exists.')
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate(self, data):
        # Django's password rules (length, not too common, not all digits, not like the username).
        candidate = User(
            username=data['username'],
            email=data['email'],
            first_name=data.get('first_name', ''),
            last_name=data.get('last_name', ''),
        )
        try:
            validate_password(data['password'], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})
        return data

    def create(self, validated_data):
        # The post_save signal gives the new account the Employee role.
        return User.objects.create_user(**validated_data)


class UpdateUserSerializer(serializers.ModelSerializer):
    """What an admin may change on an existing account. The username (the login) stays fixed."""

    email = serializers.EmailField(
        max_length=254,
        error_messages={
            'required': 'Email is required.',
            'blank': 'Email is required.',
            'invalid': 'Enter a valid email address.',
        }
    )

    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'is_active']

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate_is_active(self, value):
        # An admin locking themselves out could leave nobody able to manage users.
        if not value and self.instance.pk == self.context['request'].user.pk:
            raise serializers.ValidationError('You cannot deactivate your own account.')
        return value


class ResetPasswordSerializer(serializers.Serializer):
    """A new password an admin sets for an existing account (`instance` is that account)."""

    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=128,
        error_messages={
            'required': 'Password is required.',
            'blank': 'Password is required.',
        }
    )

    def validate_password(self, value):
        try:
            validate_password(value, user=self.instance)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def update(self, user, validated_data):
        user.set_password(validated_data['password'])
        user.save(update_fields=['password'])
        return user


class RefreshSerializer(TokenRefreshSerializer):
    """Token refresh that also honours password changes.

    The library only checks the password fingerprint on access tokens, so a refresh token from
    before a password reset would keep handing out (useless) access tokens. Refuse it here so
    the client learns straight away that it has to sign in again.
    """

    def validate(self, attrs):
        token = self.token_class(attrs['refresh'])
        user = User.objects.filter(pk=token.payload.get(api_settings.USER_ID_CLAIM)).first()
        if user is None:
            raise AuthenticationFailed('No active account found for the given token.')
        if token.payload.get(api_settings.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password):
            raise AuthenticationFailed("The user's password has been changed.")
        return super().validate(attrs)
