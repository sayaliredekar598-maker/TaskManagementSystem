
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  TaskService,
  Task,
  TaskPayload,
  TaskStatus,
  TaskPriority,
  TaskFilters,
  TaskSummary
} from './services/task';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {

  tasks: Task[] = [];

  summary: TaskSummary = {
    by_status: [],
    by_priority: []
  };

  loading = false;
  errorMessage = '';
  successMessage = '';

  showForm = false;
  editingTaskId: number | null = null;

  statusFilter: TaskStatus | '' = '';
  priorityFilter: TaskPriority | '' = '';

  formData: TaskPayload = {
    title: '',
    description: '',
    status: 'To Do',
    priority: 'Medium',
    assigned_to: ''
  };

  constructor(private taskService: TaskService) {}

  ngOnInit(): void {
    this.loadTasks();
    this.loadSummary();
  }

  // Load all tasks
  loadTasks(): void {
    this.loading = true;
    this.errorMessage = '';

    const filters: TaskFilters = {};

    if (this.statusFilter) {
      filters.status = this.statusFilter;
    }

    if (this.priorityFilter) {
      filters.priority = this.priorityFilter;
    }

    this.taskService.getTasks(filters).subscribe({
      next: (data) => {
        this.tasks = data;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.handleError(error);
      }
    });
  }

  // Load dashboard summary
  loadSummary(): void {
    this.taskService.getSummary().subscribe({
      next: (data) => {
        this.summary = data;
      },
      error: (error) => {
        this.handleError(error);
      }
    });
  }

  // Get count by status
  getStatusCount(status: string): number {
    return this.summary.by_status.find(
      item => item.status === status
    )?.count || 0;
  }

  // Get total tasks
  getTotalTasks(): number {
    return this.summary.by_status.reduce(
      (total, item) => total + item.count, 0
    );
  }

  // Open new task form
  openAddForm(): void {
    this.resetForm();
    this.showForm = true;
  }

  // Edit task
  editTask(task: Task): void {
    this.editingTaskId = task.id;

    this.formData = {
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      assigned_to: task.assigned_to
    };

    this.showForm = true;
  }

  // Create or update task
  saveTask(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.formData.title.trim()) {
      this.errorMessage = 'Task title is required.';
      return;
    }

    const request = this.editingTaskId
      ? this.taskService.updateTask(this.editingTaskId, this.formData)
      : this.taskService.createTask(this.formData);

    request.subscribe({
      next: () => {
        this.successMessage = this.editingTaskId
          ? 'Task updated successfully!'
          : 'Task created successfully!';

        this.showForm = false;
        this.resetForm();
        this.loadTasks();
        this.loadSummary();
      },
      error: (error) => {
        this.handleError(error);
      }
    });
  }

  // Update task status
  updateTaskStatus(task: Task, status: TaskStatus): void {
    const data: TaskPayload = {
      title: task.title,
      description: task.description,
      status: status,
      priority: task.priority,
      assigned_to: task.assigned_to
    };

    this.taskService.updateTask(task.id, data).subscribe({
      next: () => {
        this.successMessage = 'Task status updated!';
        this.loadTasks();
        this.loadSummary();
      },
      error: (error) => {
        this.handleError(error);
      }
    });
  }

  // Delete task (soft delete)
  deleteTask(id: number): void {
    if (!confirm('Are you sure you want to delete this task?')) {
      return;
    }

    this.taskService.deleteTask(id).subscribe({
      next: () => {
        this.successMessage = 'Task deleted successfully!';
        this.loadTasks();
        this.loadSummary();
      },
      error: (error) => {
        this.handleError(error);
      }
    });
  }

  // Reset task form
  resetForm(): void {
    this.editingTaskId = null;

    this.formData = {
      title: '',
      description: '',
      status: 'To Do',
      priority: 'Medium',
      assigned_to: ''
    };
  }

  // Close form
  closeForm(): void {
    this.showForm = false;
    this.resetForm();
  }

  // Handle API errors
  handleError(error: any): void {
    console.error('API Error:', error);

    this.errorMessage =
      error?.error?.message ||
      'Something went wrong. Please try again.';
  }
}
