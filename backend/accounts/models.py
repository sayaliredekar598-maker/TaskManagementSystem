from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver


class UserProfile(models.Model):

    class Role(models.TextChoices):
        ADMIN = 'Admin', 'Admin'
        EMPLOYEE = 'Employee', 'Employee'

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='profile'
    )

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.EMPLOYEE
    )

    def __str__(self):
        return f"{self.user.username} - {self.role}"


@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):

    if created:
        role = (
            UserProfile.Role.ADMIN
            if instance.is_superuser
            else UserProfile.Role.EMPLOYEE
        )

        UserProfile.objects.create(
            user=instance,
            role=role
        )