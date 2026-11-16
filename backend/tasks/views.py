from rest_framework import generics
from rest_framework.response import Response
from rest_framework import status
from .models import Task
from .serializers import TaskSerializer
from django.db import connection
from rest_framework.views import APIView


class TaskListCreateView(generics.ListCreateAPIView):

    serializer_class = TaskSerializer

    def get_queryset(self):
        queryset = Task.objects.filter(is_deleted=False)

        task_status = self.request.query_params.get('status')
        priority = self.request.query_params.get('priority')

        if task_status:
            queryset = queryset.filter(status=task_status)

        if priority:
            queryset = queryset.filter(priority=priority)

        return queryset.order_by('-created_date')


class TaskDetailView(generics.RetrieveUpdateDestroyAPIView):

    serializer_class = TaskSerializer

    def get_queryset(self):
        return Task.objects.filter(is_deleted=False)

    def destroy(self, request, *args, **kwargs):
        task = self.get_object()
        task.is_deleted = True
        task.save()

        return Response(
            {"message": "Task deleted successfully"},
            status=status.HTTP_200_OK
        )
class TaskSummaryView(APIView):

    def get(self, request):

        with connection.cursor() as cursor:

            # Count tasks by status
            cursor.execute("""
                SELECT status, COUNT(*) AS total
                FROM tasks_task
                WHERE is_deleted = %s
                GROUP BY status
            """, [False])

            status_rows = cursor.fetchall()

            # Count tasks by priority
            cursor.execute("""
                SELECT priority, COUNT(*) AS total
                FROM tasks_task
                WHERE is_deleted = %s
                GROUP BY priority
            """, [False])

            priority_rows = cursor.fetchall()

        return Response({
            "by_status": [
                {"status": row[0], "count": row[1]}
                for row in status_rows
            ],
            "by_priority": [
                {"priority": row[0], "count": row[1]}
                for row in priority_rows
            ]
        })