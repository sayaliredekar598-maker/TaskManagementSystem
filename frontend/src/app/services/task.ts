
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export type TaskStatus = 'To Do' | 'In Progress' | 'Done';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Task {
  id: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigned_to: string;
  created_date: string;
  modified_date: string;
  is_deleted: boolean;
}

export type TaskPayload = {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigned_to: string;
};

export interface TaskFilters {
  status?: TaskStatus;
  priority?: TaskPriority;
}

export interface TaskSummary {
  by_status: { status: string; count: number }[];
  by_priority: { priority: string; count: number }[];
}

@Injectable({
  providedIn: 'root',
})
export class TaskService {
  private apiUrl = 'http://127.0.0.1:8000/api/tasks/';

  constructor(private http: HttpClient) {}

  // Get all tasks with optional filters
  getTasks(filters?: TaskFilters): Observable<Task[]> {
    let params = new HttpParams();

    if (filters?.status) {
      params = params.set('status', filters.status);
    }

    if (filters?.priority) {
      params = params.set('priority', filters.priority);
    }

    return this.http.get<Task[]>(this.apiUrl, { params });
  }

  // Get one task by ID
  getTask(id: number): Observable<Task> {
    return this.http.get<Task>(`${this.apiUrl}${id}/`);
  }

  // Create a new task
  createTask(data: TaskPayload): Observable<Task> {
    return this.http.post<Task>(this.apiUrl, data);
  }

  // Update an existing task
  updateTask(id: number, data: TaskPayload): Observable<Task> {
    return this.http.put<Task>(`${this.apiUrl}${id}/`, data);
  }

  // Soft delete a task
  deleteTask(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}${id}/`);
  }

  // Get dashboard summary
  getSummary(): Observable<TaskSummary> {
    return this.http.get<TaskSummary>(`${this.apiUrl}summary/`);
  }
}
