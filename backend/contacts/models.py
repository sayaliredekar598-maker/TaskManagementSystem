
from django.db import models


class Contact(models.Model):

    name = models.CharField(max_length=150)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=15)
    company = models.CharField(max_length=150, blank=True)
    address = models.TextField(blank=True)

    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Lead(models.Model):

    class Status(models.TextChoices):
        NEW = 'New', 'New'
        CONTACTED = 'Contacted', 'Contacted'
        INTERESTED = 'Interested', 'Interested'
        QUALIFIED = 'Qualified', 'Qualified'
        CONVERTED = 'Converted', 'Converted'
        LOST = 'Lost', 'Lost'

    contact = models.ForeignKey(
        Contact,
        on_delete=models.PROTECT,
        related_name='leads'
    )

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.NEW
    )

    source = models.CharField(max_length=100, blank=True)
    assigned_to = models.CharField(max_length=150, blank=True)
    follow_up_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.contact.name} - {self.status}"
