import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Activity } from '../models/task.model';
import { ActivityStore } from './activity.store';
import { IdentityService } from './identity.service';
import { TaskStore } from './task.store';

const entry = (id: number, over: Partial<Activity> = {}): Activity => ({
  id, action: 'updated', task_id: 1, task_title: 'Roadmap', actor: 'Maya',
  client_id: 'other-browser', details: 'Status: To Do → Done', created_date: new Date().toISOString(), ...over,
});

describe('ActivityStore', () => {
  let activity: ActivityStore;
  let tasks: TaskStore;
  let identity: IdentityService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    activity = TestBed.inject(ActivityStore);
    tasks = TestBed.inject(TaskStore);
    identity = TestBed.inject(IdentityService);
    vi.spyOn(tasks, 'refresh').mockImplementation(() => undefined);
  });

  it('notifies about another user\'s change, counts it as unread and refreshes quietly', () => {
    activity.ingest([entry(5)]);
    expect(tasks.toasts()[0]).toMatchObject({ kind: 'info', text: 'Maya updated “Roadmap”' });
    expect(activity.unread()).toBe(1);
    expect(tasks.refresh).toHaveBeenCalledWith(true);
    expect(activity.items()[0].id).toBe(5);
  });

  it('does NOT notify about the user\'s own changes (but keeps them in history)', () => {
    activity.ingest([entry(6, { client_id: identity.clientId })]);
    expect(tasks.toasts().length).toBe(0);
    expect(activity.unread()).toBe(0);
    expect(activity.items().length).toBe(1);
  });

  it('collapses a burst of changes into one summary toast', () => {
    activity.ingest([1, 2, 3, 4, 5].map((i) => entry(i, { actor: i % 2 ? 'Maya' : 'Daniel' })));
    expect(tasks.toasts().length).toBe(1);
    expect(tasks.toasts()[0].text).toContain('5 new changes by');
    expect(activity.unread()).toBe(5);
  });

  it('warns when someone changes the task currently open in the editor', () => {
    tasks.editing.set({ id: 1 } as never);
    activity.ingest([entry(7)]);
    expect(tasks.toasts().some((t) => t.kind === 'warning' && t.text.includes('Maya changed the task you are editing'))).toBe(true);
    activity.ingest([entry(8, { action: 'deleted' })]);
    expect(tasks.toasts().some((t) => t.text.includes('deleted the task you are editing'))).toBe(true);
  });

  it('opening the panel clears the unread badge; history keeps newest first', () => {
    activity.ingest([entry(1), entry(2)]);
    expect(activity.items().map((a) => a.id)).toEqual([2, 1]);
    activity.togglePanel();
    expect(activity.unread()).toBe(0);
    expect(activity.panelOpen()).toBe(true);
  });

  it('ignores an empty poll result', () => {
    activity.ingest([]);
    expect(tasks.toasts().length).toBe(0);
    expect(tasks.refresh).not.toHaveBeenCalled();
  });
});
