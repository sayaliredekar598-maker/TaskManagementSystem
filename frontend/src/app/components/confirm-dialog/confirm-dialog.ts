import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';

import { TaskStore } from '../../core/task.store';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-confirm-dialog',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .modal { max-width: 440px; }
    .ico { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%;
      color: var(--danger); background: var(--danger-soft); margin-bottom: 14px; }
    p { color: var(--text-2); margin-top: 6px; }
    strong { color: var(--text); overflow-wrap: anywhere; }
  `,
  template: `
    @if (store.deleteTarget(); as task) {
      <div class="backdrop" (click)="store.cancelDelete()">
        <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="del-title"
          aria-describedby="del-desc" (click)="$event.stopPropagation()">
          <div class="modal-body">
            <div>
              <div class="ico"><app-icon name="trash" [size]="22" /></div>
              <h2 id="del-title">Delete this task?</h2>
              <p id="del-desc"><strong>{{ task.title }}</strong> will be removed from your workspace.</p>
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn btn-secondary" type="button" [disabled]="store.deleting()"
              (click)="store.cancelDelete()">Cancel</button>
            <button class="btn btn-danger" type="button" [disabled]="store.deleting()"
              (click)="store.confirmDelete()">{{ store.deleting() ? 'Deleting…' : 'Delete task' }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialog {
  protected readonly store = inject(TaskStore);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.store.cancelDelete();
  }
}
