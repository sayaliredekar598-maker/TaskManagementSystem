import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';

import { ConfirmDialog } from './components/confirm-dialog/confirm-dialog';
import { Icon } from './components/icon/icon';
import { NotificationBell } from './components/notification-bell/notification-bell';
import { TaskForm } from './components/task-form/task-form';
import { Toasts } from './components/toasts/toasts';
import { ActivityStore } from './core/activity.store';
import { AuthService } from './core/auth.service';
import { TaskStore } from './core/task.store';
import { ThemeService } from './core/theme.service';

/** Breadcrumb label for the current address. */
function pageTitleFor(url: string): string {
  if (url.startsWith('/tasks')) return 'Tasks';
  if (url.startsWith('/users')) return 'Users';
  return 'Dashboard';
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, TaskForm, ConfirmDialog, Toasts, NotificationBell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit, OnDestroy {
  protected readonly store = inject(TaskStore);
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  private readonly activity = inject(ActivityStore);
  private liveUpdates?: Subscription;
  private readonly router = inject(Router);

  readonly navOpen = signal(false);
  /** Desktop sidebar can shrink to an icon rail; the choice is remembered. */
  readonly collapsed = signal(this.readCollapsed());
  readonly pageTitle = signal(pageTitleFor(this.router.url));
  readonly userMenuOpen = signal(false);

  constructor() {
    // Load data and listen for live changes only while someone is signed in.
    effect(() => {
      const signedIn = this.auth.isAuthenticated();
      // untracked: only signing in/out should re-run this, not the signals the stores read.
      untracked(() => {
        this.liveUpdates?.unsubscribe();
        this.liveUpdates = undefined;
        this.userMenuOpen.set(false);
        if (signedIn) {
          this.store.refresh();
          this.liveUpdates = this.activity.start();
        } else {
          this.store.closeForm();
          this.store.deleteTarget.set(null);
        }
      });
    });
  }

  ngOnInit(): void {
    // Close the mobile drawer after navigating.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.navOpen.set(false);
        this.pageTitle.set(pageTitleFor((e as NavigationEnd).urlAfterRedirects));
      });
  }

  ngOnDestroy(): void {
    this.liveUpdates?.unsubscribe();
  }

  toggleCollapsed(): void {
    this.collapsed.update((c) => !c);
    try {
      localStorage.setItem('taskflow-sidebar', this.collapsed() ? 'collapsed' : 'expanded');
    } catch {
      /* ignore – preference just isn't remembered */
    }
  }

  signOut(): void {
    this.auth.logout();
    this.store.notify('success', 'You have been signed out');
  }

  /** Click outside or Escape closes the account menu. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(e: Event): void {
    if (this.userMenuOpen() && !(e.target as HTMLElement | null)?.closest('.user-menu')) this.userMenuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.userMenuOpen.set(false);
  }

  /** Press N anywhere (outside inputs and dialogs) to create a task. */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement | null;
    if (el?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('[aria-modal="true"]')) return;
    if (!this.auth.isAuthenticated() || this.store.formOpen() || this.store.deleteTarget()) return;
    e.preventDefault();
    this.store.openCreate();
  }

  private readCollapsed(): boolean {
    try {
      return localStorage.getItem('taskflow-sidebar') === 'collapsed';
    } catch {
      return false;
    }
  }
}
