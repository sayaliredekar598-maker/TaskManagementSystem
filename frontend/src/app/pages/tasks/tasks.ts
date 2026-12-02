import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ErrorState } from '../../components/error-state/error-state';
import { Icon } from '../../components/icon/icon';
import { PriorityBadge } from '../../components/badges/badges';
import { TaskStore } from '../../core/task.store';
import {
  TASK_ORDERINGS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TaskPriority,
  TaskStatus,
  dueInfo,
  isOverdue,
} from '../../models/task.model';

@Component({
  selector: 'app-tasks',
  imports: [FormsModule, DatePipe, Icon, PriorityBadge, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tasks.html',
  styleUrl: './tasks.css',
})
export class TasksPage implements OnDestroy {
  protected readonly store = inject(TaskStore);
  protected readonly isOverdue = isOverdue;
  protected readonly dueInfo = dueInfo;
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly priorities = TASK_PRIORITIES;
  readonly orderings = TASK_ORDERINGS;
  readonly skeletonRows = [1, 2, 3, 4, 5];

  readonly search = signal(this.store.filters().search ?? '');
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly tabs = computed(() => {
    const map = new Map(this.store.summary().by_status.map((s) => [s.status, s.count]));
    return [
      { value: '' as const, label: 'All', count: this.store.summary().total },
      ...TASK_STATUSES.map((s) => ({ value: s, label: s, count: map.get(s) ?? 0 })),
    ];
  });

  /** Press "/" to jump to search (like GitHub / Gmail). */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (this.store.formOpen() || this.store.deleteTarget()) return;
    e.preventDefault();
    this.searchInput()?.nativeElement.focus();
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.store.setFilters({ search: value }), 300);
  }

  setStatus(value: TaskStatus | ''): void {
    this.store.setFilters({ status: value || undefined });
  }

  setPriority(value: TaskPriority | ''): void {
    this.store.setFilters({ priority: value || undefined });
  }

  clearFilters(): void {
    clearTimeout(this.searchTimer);
    this.search.set('');
    this.store.resetFilters();
  }

  initials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }
}
