from django.urls import path
from .views import TaskListCreateView, TaskDetailView, TaskSummaryView, ActivityView

urlpatterns = [
    path('activity/', ActivityView.as_view(), name='task-activity'),
    path('summary/', TaskSummaryView.as_view(), name='task-summary'),
    path('', TaskListCreateView.as_view(), name='task-list-create'),
    path('<int:pk>/', TaskDetailView.as_view(), name='task-detail'),
]