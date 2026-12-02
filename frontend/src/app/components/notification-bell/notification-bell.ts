import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, inject, signal } from '@angular/core';

import { ActivityStore } from '../../core/activity.store';
import { IdentityService } from '../../core/identity.service';
import { Activity } from '../../models/task.model';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-notification-bell',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './notification-bell.css',
  templateUrl: './notification-bell.html',
})
export class NotificationBell implements OnDestroy {
  protected readonly activity = inject(ActivityStore);
  private readonly identity = inject(IdentityService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Ticks every 30 s so "2m ago" labels stay fresh. */
  private readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 30_000);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.activity.closePanel();
  }

  /** Click anywhere outside the bell/panel closes it. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.activity.panelOpen() && !this.host.nativeElement.contains(event.target as Node)) {
      this.activity.closePanel();
    }
  }

  isMine(a: Activity): boolean {
    return a.client_id === this.identity.clientId;
  }

  icon(a: Activity): string {
    return a.action === 'created' ? 'plus' : a.action === 'deleted' ? 'trash' : 'edit';
  }

  ago(a: Activity): string {
    const secs = Math.max(0, Math.round((this.now() - new Date(a.created_date).getTime()) / 1000));
    if (secs < 45) return 'just now';
    const mins = Math.round(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
