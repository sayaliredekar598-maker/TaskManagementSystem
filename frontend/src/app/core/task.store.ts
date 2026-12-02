import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';

import { Task, TaskFilters, TaskPayload, TaskSummary, daysUntil } from '../models/task.model';
import { TaskService } from '../services/task.service';
import { errorMessage } from './errors';

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info' | 'warning';
  text: string;
}

const EMPTY_SUMMARY: TaskSummary = { total: 0, overdue: 0, by_status: [], by_priority: [] };

/** Shared application state: data, filters, dialogs and notifications. */
@Injectable({ providedIn: 'root' })
export class TaskStore {
  private readonly api = inject(TaskService);
  private readonly reload$ = new Subject<boolean>(); // true = silent (no loading state)
  private toastId = 0;

  // Data
  readonly tasks = signal<Task[]>([]);
  /** Every active task, newest first – feeds the dashboard's "recent" and "needs attention" lists. */
  readonly allTasks = signal<Task[]>([]);
  readonly recent = computed(() => this.allTasks().slice(0, 6));
  /** Unfinished tasks that are overdue or due within a week, soonest first. */
  readonly attention = computed(() =>
    this.allTasks()
      .filter((t) => t.status !== 'Done' && t.due_date && daysUntil(t.due_date) <= 7)
      .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
      .slice(0, 6),
  );
  /** Set when the task list could not be loaded (server down) so pages can offer "Retry". */
  readonly loadError = signal('');
  readonly summary = signal<TaskSummary>(EMPTY_SUMMARY);
  readonly loading = signal(true);
  readonly summaryLoaded = signal(false);
  readonly filters = signal<TaskFilters>({ ordering: '-created_date' });

  // Dialog state
  readonly formOpen = signal(false);
  readonly editing = signal<Task | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly deleteTarget = signal<Task | null>(null);
  readonly deleting = signal(false);

  readonly toasts = signal<Toast[]>([]);

  constructor() {
    // switchMap discards stale responses when filters change quickly.
    this.reload$
      .pipe(
        tap((silent) => {
          if (!silent) this.loading.set(true);
        }),
        switchMap(() =>
          this.api.getTasks(this.filters()).pipe(
            catchError((err) => {
              this.loading.set(false);
              this.loadError.set(errorMessage(err));
              this.notify('error', errorMessage(err));
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe((tasks) => {
        this.tasks.set(tasks);
        this.loadError.set('');
        this.loading.set(false);
      });
  }

  /** Load everything (list, summary, recent tasks). */
  refresh(silent = false): void {
    this.reload$.next(silent);
    this.api.getSummary().subscribe({
      next: (s) => {
        this.summary.set(s);
        this.summaryLoaded.set(true);
      },
      error: (err) => {
        this.loadError.set(errorMessage(err));
        this.notify('error', errorMessage(err));
      },
    });
    this.api.getTasks({ ordering: '-created_date' }).subscribe({
      next: (tasks) => this.allTasks.set(tasks),
      error: () => undefined,
    });
  }

  setFilters(patch: Partial<TaskFilters>): void {
    this.filters.update((f) => ({ ...f, ...patch }));
    this.reload$.next(false);
  }

  resetFilters(): void {
    this.filters.set({ ordering: this.filters().ordering });
    this.reload$.next(false);
  }

  hasActiveFilters(): boolean {
    const f = this.filters();
    return !!(f.status || f.priority || f.search?.trim());
  }

  // ---- Form dialog -------------------------------------------------------
  openCreate(): void {
    this.editing.set(null);
    this.formError.set('');
    this.formOpen.set(true);
  }

  openEdit(task: Task): void {
    this.editing.set(task);
    this.formError.set('');
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
    this.formError.set('');
  }

  save(data: TaskPayload): void {
    const editing = this.editing();
    const request = editing ? this.api.updateTask(editing.id, data) : this.api.createTask(data);

    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.closeForm();
        this.notify('success', editing ? 'Task updated' : 'Task created');
        this.refresh();
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(errorMessage(err)); // keep dialog open, preserve input
      },
    });
  }

  // ---- Delete dialog -----------------------------------------------------
  
askDelete(task: Task): void {
  if (task.status !== 'Done') {
    this.notify(
      'warning',
      'Task not completed. Only Done tasks can be deleted.'
    );
    return;
  }

  this.deleteTarget.set(task);
}


  cancelDelete(): void {
    if (!this.deleting()) this.deleteTarget.set(null);
  }

  confirmDelete(): void {
    const task = this.deleteTarget();
    if (!task) return;
    this.deleting.set(true);
    this.api.deleteTask(task.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.notify('success', 'Task deleted');
        this.refresh();
      },
      error: (err) => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.notify('error', errorMessage(err));
      },
    });
  }

  // ---- Toasts ------------------------------------------------------------
  notify(kind: Toast['kind'], text: string): void {
    const id = ++this.toastId;
    this.toasts.update((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => this.dismiss(id), kind === 'error' || kind === 'warning' ? 6000 : 4000);
  }

  dismiss(id: number): void {
    this.toasts.update((t) => t.filter((x) => x.id !== id));
  }
}
