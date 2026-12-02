export const TASK_STATUSES = ['To Do', 'In Progress', 'Done'] as const;
export const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface Task {
  id: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigned_to: string;
  due_date: string | null;
  created_date: string;
  modified_date: string;
  is_deleted: boolean;
}

export type TaskPayload = Pick<
  Task,
  'title' | 'description' | 'status' | 'priority' | 'assigned_to' | 'due_date'
>;

export const TASK_ORDERINGS = [
  { value: '-created_date', label: 'Newest first' },
  { value: 'created_date', label: 'Oldest first' },
  { value: 'due_date', label: 'Due soonest' },
  { value: '-due_date', label: 'Due latest' },
  { value: 'title', label: 'Title A–Z' },
] as const;

export interface TaskFilters {
  status?: TaskStatus;
  priority?: TaskPriority;
  search?: string;
  ordering?: string;
}

export interface TaskSummary {
  total: number;
  overdue: number;
  by_status: { status: string; count: number }[];
  by_priority: { priority: string; count: number }[];
}

/** True when a task has a due date in the past and is not finished. */
export function isOverdue(task: Pick<Task, 'due_date' | 'status'>, today = new Date()): boolean {
  if (!task.due_date || task.status === 'Done') return false;
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return task.due_date < `${y}-${m}-${d}`;
}

export interface Activity {
  id: number;
  action: 'created' | 'updated' | 'deleted';
  task_id: number;
  task_title: string;
  actor: string;
  client_id: string;
  details: string;
  created_date: string;
}

export interface ActivityFeed {
  latest: number;
  results: Activity[];
}

/** Whole days from `today` until a YYYY-MM-DD date (negative = in the past). */
export function daysUntil(date: string, today = new Date()): number {
  const [y, m, d] = date.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - now) / 86_400_000);
}

export type DueTone = 'overdue' | 'today' | 'soon' | 'normal' | 'done';
export interface DueInfo {
  text: string;
  tone: DueTone;
}

/** Human friendly due-date hint, e.g. "2 days overdue", "Due tomorrow". */
export function dueInfo(task: Pick<Task, 'due_date' | 'status'>, today = new Date()): DueInfo | null {
  if (!task.due_date) return null;
  if (task.status === 'Done') return { text: '', tone: 'done' };
  const n = daysUntil(task.due_date, today);
  const plural = (v: number) => `${v} day${v === 1 ? '' : 's'}`;
  if (n < 0) return { text: `${plural(-n)} overdue`, tone: 'overdue' };
  if (n === 0) return { text: 'Due today', tone: 'today' };
  if (n === 1) return { text: 'Due tomorrow', tone: 'soon' };
  if (n <= 7) return { text: `Due in ${plural(n)}`, tone: 'soon' };
  return { text: `In ${plural(n)}`, tone: 'normal' };
}
