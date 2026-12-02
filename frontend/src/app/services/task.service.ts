import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { ActivityFeed, Task, TaskFilters, TaskPayload, TaskSummary } from '../models/task.model';

@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getTasks(filters: TaskFilters = {}): Observable<Task[]> {
    let params = new HttpParams();
    if (filters.status) params = params.set('status', filters.status);
    if (filters.priority) params = params.set('priority', filters.priority);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.ordering) params = params.set('ordering', filters.ordering);
    return this.http.get<Task[]>(this.apiUrl, { params });
  }

  getTask(id: number): Observable<Task> {
    return this.http.get<Task>(`${this.apiUrl}${id}/`);
  }

  createTask(data: TaskPayload): Observable<Task> {
    return this.http.post<Task>(this.apiUrl, data);
  }

  updateTask(id: number, data: TaskPayload): Observable<Task> {
    return this.http.put<Task>(`${this.apiUrl}${id}/`, data);
  }

  deleteTask(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}${id}/`);
  }

  /** `today` is the user's local date, so "overdue" matches what they see in their own time zone. */
  getSummary(today = new Date()): Observable<TaskSummary> {
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    return this.http.get<TaskSummary>(`${this.apiUrl}summary/`, {
      params: new HttpParams().set('today', local),
    });
  }

  /** Latest change-log entries (newest first) – used to fill the notification history. */
  getRecentActivity(limit = 20): Observable<ActivityFeed> {
    return this.http.get<ActivityFeed>(`${this.apiUrl}activity/`, {
      params: new HttpParams().set('limit', limit),
    });
  }

  /** Entries newer than `after` (oldest first) – used for live polling. */
  getActivityAfter(after: number): Observable<ActivityFeed> {
    return this.http.get<ActivityFeed>(`${this.apiUrl}activity/`, {
      params: new HttpParams().set('after', after),
    });
  }
}
