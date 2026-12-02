import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ErrorState } from '../../components/error-state/error-state';
import { Icon } from '../../components/icon/icon';
import { PriorityBadge, StatusBadge } from '../../components/badges/badges';
import { TaskStore } from '../../core/task.store';
import { AuthService } from '../../core/auth.service';
import { TASK_PRIORITIES, TASK_STATUSES, TaskStatus, dueInfo, isOverdue } from '../../models/task.model';

// Charts use the brighter --chart-* palette (3:1 on the surface); text uses the darker tokens (4.5:1).
const STATUS_COLOR: Record<string, string> = {
  'To Do': 'var(--chart-todo)',
  'In Progress': 'var(--chart-progress)',
  Done: 'var(--chart-done)',
};
const PRIORITY_COLOR: Record<string, string> = {
  Low: 'var(--chart-low)',
  Medium: 'var(--chart-medium)',
  High: 'var(--chart-high)',
  Critical: 'var(--chart-critical)',
};

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, Icon, StatusBadge, PriorityBadge, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class DashboardPage {
  protected readonly store = inject(TaskStore);
  private readonly auth = inject(AuthService);
  protected readonly isOverdue = isOverdue;
  protected readonly dueInfo = dueInfo;

  readonly today = new Date();
  readonly greeting = (() => {
    const h = this.today.getHours();
    const part = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const first = (this.auth.user()?.name ?? '').split(' ')[0];
    return first ? `${part}, ${first}` : part;
  })();

  readonly statuses = TASK_STATUSES;
  readonly statusColor = STATUS_COLOR;

  private readonly statusCounts = computed(() => {
    const map = new Map(this.store.summary().by_status.map((s) => [s.status, s.count]));
    return TASK_STATUSES.map((s) => ({ label: s, count: map.get(s) ?? 0, color: STATUS_COLOR[s] }));
  });

  readonly total = computed(() => this.store.summary().total);
  readonly done = computed(() => this.statusCounts().find((s) => s.label === 'Done')?.count ?? 0);
  readonly completion = computed(() => (this.total() ? Math.round((this.done() / this.total()) * 100) : 0));
  readonly statusLegend = this.statusCounts;

  readonly donut = computed(() => {
    const total = this.total();
    if (!total) return 'conic-gradient(var(--border) 0 100%)';
    let acc = 0;
    const stops = this.statusCounts()
      .filter((s) => s.count)
      .map((s) => {
        const from = acc;
        acc += (s.count / total) * 100;
        return `${s.color} ${from}% ${acc}%`;
      });
    return `conic-gradient(${stops.join(', ')})`;
  });

  readonly priorityBars = computed(() => {
    const map = new Map(this.store.summary().by_priority.map((p) => [p.priority, p.count]));
    const max = Math.max(1, ...TASK_PRIORITIES.map((p) => map.get(p) ?? 0));
    return TASK_PRIORITIES.map((p) => ({
      label: p,
      count: map.get(p) ?? 0,
      width: ((map.get(p) ?? 0) / max) * 100,
      color: PRIORITY_COLOR[p],
    }));
  });

  count(status: TaskStatus): number {
    return this.statusCounts().find((s) => s.label === status)?.count ?? 0;
  }

  filterBy(status: TaskStatus | ''): void {
    this.store.resetFilters();
    if (status) this.store.setFilters({ status });
  }
}
