import datetime

from django.db import connection
from django.db.models import F, Max, Q
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Activity, Task
from .serializers import ActivitySerializer, TaskSerializer


TRACKED_FIELDS = (
    ('title', 'Title'),
    ('status', 'Status'),
    ('priority', 'Priority'),
    ('assigned_to', 'Assignee'),
    ('due_date', 'Due date'),
    ('description', 'Description'),
)


def get_actor(request):
    """Who is making this request? The signed-in user, plus the browser-tab id the client sends
    so a tab can tell its own changes from everybody else's."""
    user = request.user
    name = (user.get_full_name() or user.get_username())[:80]
    client_id = request.headers.get('X-Client-Id', '').strip()[:64]
    return (name or 'Someone'), client_id


def record_activity(request, action, task, details=''):
    actor, client_id = get_actor(request)
    Activity.objects.create(
        action=action,
        task_id=task.id,
        task_title=task.title,
        actor=actor,
        client_id=client_id,
        details=details[:500],
    )


def describe_changes(before, task):
    """Human readable diff between the saved values before and after an update."""
    parts = []
    for field, label in TRACKED_FIELDS:
        old, new = before[field], getattr(task, field)
        if old == new:
            continue
        if field == 'description':
            parts.append('Description edited')
        elif field == 'title':
            parts.append(f'Renamed from "{old}"')
        else:
            parts.append(f'{label}: {old or "none"} → {new or "none"}')
    return '; '.join(parts)


class TaskListCreateView(generics.ListCreateAPIView):
    serializer_class = TaskSerializer

    ALLOWED_ORDERING = {
        'created_date', '-created_date', 'due_date', '-due_date', 'title', '-title',
    }

    def get_queryset(self):
        queryset = Task.objects.filter(is_deleted=False)
        params = self.request.query_params

        task_status = params.get('status')
        if task_status:
            if task_status not in Task.Status.values:
                raise ValidationError({'status': f'Invalid status "{task_status}".'})
            queryset = queryset.filter(status=task_status)

        priority = params.get('priority')
        if priority:
            if priority not in Task.Priority.values:
                raise ValidationError({'priority': f'Invalid priority "{priority}".'})
            queryset = queryset.filter(priority=priority)

        search = (params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(assigned_to__icontains=search)
            )

        ordering = params.get('ordering') or '-created_date'
        if ordering not in self.ALLOWED_ORDERING:
            raise ValidationError({'ordering': f'Invalid ordering "{ordering}".'})
        if ordering.lstrip('-') == 'due_date':
            # Tasks without a due date always sort last.
            field = F('due_date')
            field = field.desc(nulls_last=True) if ordering.startswith('-') else field.asc(nulls_last=True)
            return queryset.order_by(field, '-id')

        return queryset.order_by(ordering, '-id')

    def perform_create(self, serializer):
        task = serializer.save()
        record_activity(self.request, Activity.Action.CREATED, task)


class TaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TaskSerializer

    def get_queryset(self):
        return Task.objects.filter(is_deleted=False)

    def perform_update(self, serializer):
        before = {f: getattr(serializer.instance, f) for f, _ in TRACKED_FIELDS}
        task = serializer.save()
        details = describe_changes(before, task)
        if details:  # ignore no-op saves so nobody gets a pointless notification
            record_activity(self.request, Activity.Action.UPDATED, task, details)

    def destroy(self, request, *args, **kwargs):
        task = self.get_object()

        # Allow deletion only when task status is Done
        if task.status != Task.Status.DONE:
            return Response(
                {
                    "success": False,
                    "message": "Task not completed. Only Done tasks can be deleted."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Soft delete
        task.is_deleted = True
        task.save(update_fields=['is_deleted', 'modified_date'])

        record_activity(request, Activity.Action.DELETED, task)

        return Response(
            {"message": "Task deleted successfully"},
            status=status.HTTP_200_OK,
        )


class TaskSummaryView(APIView):
    """Dashboard counts grouped by status and priority (raw SQL GROUP BY).

    ``?today=YYYY-MM-DD`` lets the browser say what "today" is for the user, so the overdue
    count matches their local calendar (the server runs in UTC). Defaults to the server date.
    """

    @staticmethod
    def _today(request):
        raw = request.query_params.get('today')
        if not raw:
            return timezone.localdate()
        try:
            return datetime.date.fromisoformat(raw)
        except ValueError:
            raise ValidationError({'today': 'Use the format YYYY-MM-DD.'})

    def _group_counts(self, cursor, column):
        table = connection.ops.quote_name(Task._meta.db_table)
        col = connection.ops.quote_name(column)
        cursor.execute(
            f"SELECT {col}, COUNT(*) FROM {table} "
            f"WHERE is_deleted = %s GROUP BY {col}",
            [False],
        )
        return cursor.fetchall()

    def get(self, request):
        with connection.cursor() as cursor:
            status_rows = self._group_counts(cursor, 'status')
            priority_rows = self._group_counts(cursor, 'priority')

        overdue = Task.objects.filter(
            is_deleted=False, due_date__lt=self._today(request)
        ).exclude(status=Task.Status.DONE).count()

        return Response({
            "total": sum(c for _, c in status_rows),
            "overdue": overdue,
            "by_status": [
                {"status": s, "count": c} for s, c in status_rows
            ],
            "by_priority": [
                {"priority": p, "count": c} for p, c in priority_rows
            ],
        })


class ActivityView(APIView):
    """Change feed used for live notifications.

    * ``?after=<id>``  – entries newer than ``id`` (oldest first); used for polling.
    * ``?limit=<n>``   – the latest ``n`` entries (newest first); used to fill the history.
    The response always carries ``latest``, the highest activity id.
    """

    MAX = 100

    @staticmethod
    def _int(params, name, default):
        value = params.get(name)
        if value is None:
            return default
        try:
            return int(value)
        except (TypeError, ValueError):
            raise ValidationError({name: f'"{name}" must be a whole number.'})

    def get(self, request):
        params = request.query_params

        if 'after' in params:
            after = self._int(params, 'after', 0)
            rows = Activity.objects.filter(id__gt=after).order_by('id')[:self.MAX]
        else:
            limit = max(1, min(self._int(params, 'limit', 20), self.MAX))
            rows = Activity.objects.order_by('-id')[:limit]

        latest = Activity.objects.aggregate(m=Max('id'))['m'] or 0
        return Response({
            'latest': latest,
            'results': ActivitySerializer(rows, many=True).data,
        })
