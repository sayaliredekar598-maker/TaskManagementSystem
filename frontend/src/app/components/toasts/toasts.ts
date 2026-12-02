import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TaskStore } from '../../core/task.store';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-toasts',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { position: fixed; right: 20px; bottom: 20px; z-index: 80; display: grid; gap: 10px; width: min(360px, calc(100vw - 32px)); }
    .toast { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 10px;
      background: var(--surface); border: 1px solid var(--border); border-left-width: 4px; box-shadow: var(--shadow);
      animation: pop .2s ease-out; font-weight: 500; }
    .toast.success { border-left-color: var(--done); }
    .toast.success app-icon:first-child { color: var(--done); }
    .toast.info { border-left-color: var(--brand); }
    .toast.info app-icon:first-child { color: var(--brand); }
    .toast.warning { border-left-color: var(--medium); }
    .toast.warning app-icon:first-child { color: var(--medium); }
    .toast.error { border-left-color: var(--danger); }
    .toast.error app-icon:first-child { color: var(--danger); }
    .toast span { flex: 1; }
    button { all: unset; cursor: pointer; color: var(--text-3); display: inline-flex; padding: 2px; border-radius: 4px; }
    button:hover { color: var(--text); }
    button:focus-visible { box-shadow: var(--focus); }
  `,
  template: `
    @for (t of store.toasts(); track t.id) {
      <div class="toast" [class]="'toast ' + t.kind" [attr.role]="t.kind === 'error' || t.kind === 'warning' ? 'alert' : 'status'">
        <app-icon [name]="icons[t.kind]" />
        <span>{{ t.text }}</span>
        <button type="button" aria-label="Dismiss notification" (click)="store.dismiss(t.id)">
          <app-icon name="close" [size]="16" />
        </button>
      </div>
    }
  `,
})
export class Toasts {
  protected readonly store = inject(TaskStore);
  protected readonly icons = { success: 'check', error: 'alert', warning: 'alert', info: 'info' } as const;
}
