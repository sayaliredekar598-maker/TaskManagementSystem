from django.db import models


class Task(models.Model):

    class Status(models.TextChoices):
        TODO = "To Do", "To Do"
        IN_PROGRESS = "In Progress", "In Progress"
        DONE = "Done", "Done"

    class Priority(models.TextChoices):
        LOW = "Low", "Low"
        MEDIUM = "Medium", "Medium"
        HIGH = "High", "High"
        CRITICAL = "Critical", "Critical"

    title = models.CharField(max_length=200)

    description = models.TextField(blank=True)

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.TODO
    )

    priority = models.CharField(
        max_length=20,
        choices=Priority.choices,
        default=Priority.MEDIUM
    )

    assigned_to = models.CharField(
        max_length=150,
        blank=True
    )

    due_date = models.DateField(null=True, blank=True)

    created_date = models.DateTimeField(auto_now_add=True)

    modified_date = models.DateTimeField(auto_now=True)

    is_deleted = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_date']
        indexes = [
            models.Index(fields=['is_deleted', 'status']),
            models.Index(fields=['is_deleted', 'priority']),
        ]

    def __str__(self):
        return self.title


class Activity(models.Model):
    """Audit/notification log: one row per change made by a user."""

    class Action(models.TextChoices):
        CREATED = "created", "created"
        UPDATED = "updated", "updated"
        DELETED = "deleted", "deleted"

    action = models.CharField(max_length=10, choices=Action.choices)
    # Plain integer (not a ForeignKey) so the entry survives the task being removed.
    task_id = models.PositiveIntegerField()
    task_title = models.CharField(max_length=200)
    actor = models.CharField(max_length=80)
    client_id = models.CharField(max_length=64, blank=True)
    details = models.CharField(max_length=500, blank=True)
    created_date = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-id']
        verbose_name_plural = 'activities'

    def __str__(self):
        return f"{self.actor} {self.action} {self.task_title}"
