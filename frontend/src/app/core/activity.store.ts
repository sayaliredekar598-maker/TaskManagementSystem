import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Subscription, catchError, exhaustMap, filter, tap, timer } from 'rxjs';

import { Activity } from '../models/task.model';
import { TaskService } from '../services/task.service';
import { IdentityService } from './identity.service';
import { TaskStore } from './task.store';

export const POLL_INTERVAL_MS = 3000;
const MAX_ITEMS = 50;
const MAX_INDIVIDUAL_TOASTS = 3;

/** Live notifications: polls the change feed and tells the user what others did. */
@Injectable({ providedIn: 'root' })
export class ActivityStore {
  private readonly api = inject(TaskService);
  private readonly store = inject(TaskStore);
  private readonly identity = inject(IdentityService);

  private cursor = 0;

  /** Newest first. */
  readonly items = signal<Activity[]>([]);
  readonly unread = signal(0);
  readonly panelOpen = signal(false);

  /** True once the history/cursor has been loaded; polling never starts from an unknown position. */
  private ready = false;

  /** Load history, then keep checking for new changes. Call `.unsubscribe()` to stop. */
  start(): Subscription {
    const sub = new Subscription();

    sub.add(this.load().subscribe());

    sub.add(
      timer(POLL_INTERVAL_MS, POLL_INTERVAL_MS)
        .pipe(
          filter(() => !document.hidden), // don't poll background tabs
          // exhaustMap: never stack requests if the server is slow.
          // If the first load failed (e.g. backend was still starting) retry it instead of
          // polling from cursor 0, which would replay the whole history as "new" changes.
          exhaustMap(() => (this.ready ? this.poll() : this.load())),
        )
        .subscribe(),
    );

    return sub;
  }

  private load() {
    return this.api.getRecentActivity(20).pipe(
      tap((feed) => {
        this.items.set(feed.results);
        this.cursor = feed.latest; // only changes from now on are "new"
        this.ready = true;
      }),
      catchError(() => EMPTY),
    );
  }

  private poll() {
    return this.api.getActivityAfter(this.cursor).pipe(
      tap((feed) => this.ingest(feed.results)),
      catchError(() => EMPTY),
    );
  }

  /** Process new entries (oldest first). Exposed for testing. */
  ingest(entries: Activity[]): void {
    if (!entries.length) return;

    this.cursor = Math.max(this.cursor, ...entries.map((e) => e.id));
    this.items.update((list) => [...[...entries].reverse(), ...list].slice(0, MAX_ITEMS));

    const others = entries.filter((e) => e.client_id !== this.identity.clientId);
    if (!others.length) return; // only my own changes – I already saw my own toast

    this.unread.update((n) => n + others.length);

    if (others.length <= MAX_INDIVIDUAL_TOASTS) {
      others.forEach((e) => this.store.notify('info', this.describe(e)));
    } else {
      const people = [...new Set(others.map((e) => e.actor))];
      this.store.notify('info', `${others.length} new changes by ${people.slice(0, 2).join(', ')}${people.length > 2 ? ' and others' : ''}`);
    }

    // Warn when someone changed the task I currently have open in the editor.
    const editing = this.store.editing();
    const clash = editing && others.find((e) => e.task_id === editing.id);
    if (clash) {
      this.store.notify(
        'warning',
        clash.action === 'deleted'
          ? `${clash.actor} deleted the task you are editing.`
          : `${clash.actor} changed the task you are editing. Saving will overwrite their changes.`,
      );
    }

    this.store.refresh(true); // update lists/dashboard quietly
  }

  describe(e: Activity): string {
    const verb = e.action === 'created' ? 'created' : e.action === 'deleted' ? 'deleted' : 'updated';
    return `${e.actor} ${verb} “${e.task_title}”`;
  }

  togglePanel(): void {
    this.panelOpen.update((o) => !o);
    if (this.panelOpen()) this.unread.set(0);
  }

  closePanel(): void {
    this.panelOpen.set(false);
  }
}
