import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon } from '../icon/icon';

@Component({
  selector: 'app-error-state',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .box { display: grid; justify-items: center; gap: 8px; padding: 48px 20px; text-align: center; }
    .ico { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; color: var(--danger-fg); background: var(--danger-soft); }
    p { margin: 0; color: var(--text-3); max-width: 420px; }
    strong { color: var(--text); font-size: 15px; }
    .btn { margin-top: 10px; }
  `,
  template: `
    <div class="box" role="alert">
      <span class="ico"><app-icon name="alert" [size]="22" /></span>
      <strong>We couldn't load your tasks</strong>
      <p>{{ message() }}</p>
      <button class="btn btn-secondary" type="button" (click)="retry.emit()">
        <app-icon name="refresh" [size]="16" /> Try again
      </button>
    </div>
  `,
})
export class ErrorState {
  message = input('Something went wrong. Please try again.');
  retry = output<void>();
}
