
import re
from rest_framework import serializers
from .models import Contact, Lead


class ContactSerializer(serializers.ModelSerializer):

    class Meta:
        model = Contact
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Contact name is required."
            )

        return value

    def validate_phone(self, value):
        value = value.strip()

        if not re.fullmatch(r'[0-9]{10,15}', value):
            raise serializers.ValidationError(
                "Phone number must contain 10 to 15 digits."
            )

        return value

    def validate_email(self, value):
        value = value.strip()

        if value and Contact.objects.filter(
            email__iexact=value
        ).exclude(pk=self.instance.pk if self.instance else None).exists():
            raise serializers.ValidationError(
                "This email is already registered."
            )

        return value


class LeadSerializer(serializers.ModelSerializer):

    contact_name = serializers.CharField(
        source='contact.name',
        read_only=True
    )

    class Meta:
        model = Lead
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_status(self, value):
        valid_statuses = Lead.Status.values

        if value not in valid_statuses:
            raise serializers.ValidationError(
                "Invalid lead status."
            )

        return value

    def validate_follow_up_date(self, value):
        if value and value < serializers.DateField().to_internal_value(
            serializers.DateField().to_representation(
                __import__('datetime').date.today()
            )
        ):
            raise serializers.ValidationError(
                "Follow-up date cannot be in the past."
            )

        return value
