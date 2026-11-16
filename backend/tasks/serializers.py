from rest_framework import serializers
from .models import Task


class TaskSerializer(serializers.ModelSerializer):
    title = serializers.CharField(
        required=True,
        allow_blank=False,
        error_messages={
            'blank': 'Title is required and cannot be empty.',
            'required': 'Title is required.'
        }
    )

    class Meta:
        model = Task

        fields = [
            'id',
            'title',
            'description',
            'status',
            'priority',
            'assigned_to',
            'created_date',
            'modified_date',
            'is_deleted'
        ]

        read_only_fields = [
            'id',
            'created_date',
            'modified_date',
            'is_deleted'
        ]

    def validate_title(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError(
                "Title is required and cannot be empty."
            )

        return value.strip()