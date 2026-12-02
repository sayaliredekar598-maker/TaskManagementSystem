from django.shortcuts import render

from rest_framework import generics
from rest_framework.response import Response
from .models import Contact, Lead
from .serializers import ContactSerializer, LeadSerializer


class ContactListCreateView(generics.ListCreateAPIView):
    queryset = Contact.objects.filter(is_deleted=False)
    serializer_class = ContactSerializer


class ContactDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ContactSerializer

    def get_queryset(self):
        return Contact.objects.filter(is_deleted=False)

    def perform_destroy(self, instance):
        instance.is_deleted = True
        instance.save(update_fields=['is_deleted'])


class LeadListCreateView(generics.ListCreateAPIView):
    queryset = Lead.objects.filter(is_deleted=False)
    serializer_class = LeadSerializer


class LeadDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Lead.objects.filter(is_deleted=False)
    serializer_class = LeadSerializer

    def get_queryset(self):
        return Lead.objects.filter(is_deleted=False)

    def perform_destroy(self, instance):
        instance.is_deleted = True
        instance.save(update_fields=['is_deleted'])