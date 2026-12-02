from rest_framework import serializers
from .models import Activity, Task


class TaskSerializer(serializers.ModelSerializer):
    title = serializers.CharField(
        required=True,
        allow_blank=False,
        max_length=200,
        error_messages={
            'blank': 'Title is required and cannot be empty.',
            'max_length': 'Title cannot be longer than 200 characters.',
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
            'due_date',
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

    def validate_assigned_to(self, value):
        return value.strip()



class ActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = [
            'id', 'action', 'task_id', 'task_title',
            'actor', 'client_id', 'details', 'created_date',
        ]
