import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { daysUntil, dueInfo, isOverdue } from '../models/task.model';
import { TaskStore } from './task.store';

describe('TaskStore', () => {
  let store: TaskStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(TaskStore);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const list = () => http.match((r) => r.url === environment.apiUrl && r.method === 'GET');

  it('sends filters, search and ordering as query params', () => {
    store.setFilters({ status: 'Done', search: ' report ', ordering: 'due_date' });
    const req = list()[0];
    expect(req.request.params.get('status')).toBe('Done');
    expect(req.request.params.get('search')).toBe('report');
    expect(req.request.params.get('ordering')).toBe('due_date');
    req.flush([]);
    expect(store.loading()).toBe(false);
  });

  it('only applies the latest response when filters change quickly', () => {
    store.setFilters({ status: 'To Do' });
    store.setFilters({ status: 'Done' });
    const [first, second] = list();
    expect(first.cancelled).toBe(true);
    second.flush([{ id: 9 }]);
    expect(store.tasks().length).toBe(1);
  });

  it('resets filters but keeps the chosen sort order', () => {
    store.setFilters({ status: 'Done', ordering: 'title' });
    list().forEach((r) => r.flush([]));
    store.resetFilters();
    list().forEach((r) => r.flush([]));
    expect(store.filters()).toEqual({ ordering: 'title' });
  });

  it('notifies on error and stops loading', () => {
    store.setFilters({ status: 'Done' });
    list()[0].flush({ message: 'Invalid status' }, { status: 400, statusText: 'Bad' });
    expect(store.loading()).toBe(false);
    expect(store.toasts()[0].text).toBe('Invalid status');
  });

  it('deletes via the confirm flow and refreshes', () => {
    store.askDelete({ id: 4, title: 't', status: 'Done' } as never); // only finished tasks can be deleted
    store.confirmDelete();
    http.expectOne(`${environment.apiUrl}4/`).flush({ message: 'ok' });
    expect(store.deleteTarget()).toBeNull();
    expect(store.toasts()[0].text).toBe('Task deleted');
    http.match(() => true).forEach((r) => r.flush(r.request.url.endsWith('summary/') ? {} : []));
  });
});

describe('isOverdue', () => {
  const today = new Date(2026, 5, 15);
  it('is true only for past, unfinished tasks', () => {
    expect(isOverdue({ due_date: '2026-06-14', status: 'To Do' }, today)).toBe(true);
    expect(isOverdue({ due_date: '2026-06-15', status: 'To Do' }, today)).toBe(false);
    expect(isOverdue({ due_date: '2026-06-01', status: 'Done' }, today)).toBe(false);
    expect(isOverdue({ due_date: null, status: 'To Do' }, today)).toBe(false);
  });
});

describe('TaskStore dashboard lists', () => {
  const day = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  it('"needs attention" = unfinished tasks overdue or due within 7 days, soonest first', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const store = TestBed.inject(TaskStore);
    const t = (id: number, due: string | null, status = 'To Do') => ({ id, due_date: due, status }) as never;
    store.allTasks.set([
      t(1, day(3)), t(2, day(-2)), t(3, day(20)), t(4, null), t(5, day(-9), 'Done'), t(6, day(0)), t(7, day(8)),
    ]);
    expect(store.attention().map((x) => x.id)).toEqual([2, 6, 1]); // -2d, today, +3d
    expect(store.recent().length).toBe(6); // capped
  });
});

describe('due date helpers', () => {
  const today = new Date(2026, 5, 15); // 15 Jun 2026
  it('daysUntil counts whole calendar days, including month ends', () => {
    expect(daysUntil('2026-06-15', today)).toBe(0);
    expect(daysUntil('2026-06-16', today)).toBe(1);
    expect(daysUntil('2026-06-10', today)).toBe(-5);
    expect(daysUntil('2026-07-01', today)).toBe(16);
  });
  it('dueInfo gives friendly text and tone', () => {
    const i = (due: string | null, status: never = 'To Do' as never) => dueInfo({ due_date: due, status }, today);
    expect(i(null)).toBeNull();
    expect(i('2026-06-13')).toEqual({ text: '2 days overdue', tone: 'overdue' });
    expect(i('2026-06-14')).toEqual({ text: '1 day overdue', tone: 'overdue' });
    expect(i('2026-06-15')).toEqual({ text: 'Due today', tone: 'today' });
    expect(i('2026-06-16')).toEqual({ text: 'Due tomorrow', tone: 'soon' });
    expect(i('2026-06-20')).toEqual({ text: 'Due in 5 days', tone: 'soon' });
    expect(i('2026-06-30')).toEqual({ text: 'In 15 days', tone: 'normal' });
    expect(i('2026-06-01', 'Done' as never)).toEqual({ text: '', tone: 'done' });
  });
});
