from django.contrib import admin

from .models import Activity, Task


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'status', 'priority', 'assigned_to', 'due_date', 'is_deleted')
    list_filter = ('status', 'priority', 'is_deleted')
    search_fields = ('title', 'description', 'assigned_to')


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ('id', 'created_date', 'actor', 'action', 'task_title', 'details')
    list_filter = ('action',)
