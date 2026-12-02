import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ErrorState } from '../../components/error-state/error-state';
import { Icon } from '../../components/icon/icon';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { TaskStore } from '../../core/task.store';
import { NewEmployee, User } from '../../models/user.model';
import { UserService } from '../../services/user.service';

type Field = keyof NewEmployee;
const FIELDS: Field[] = ['first_name', 'last_name', 'username', 'email', 'password'];
const EMPTY: NewEmployee = { first_name: '', last_name: '', username: '', email: '', password: '' };
const MIN_PASSWORD = 8;

/** Quick client-side check; the server applies the full password rules. Returns '' when fine. */
function passwordProblem(password: string): string {
  if (!password) return 'Password is required.';
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (/^\d+$/.test(password)) return 'The password cannot be only numbers.';
  return '';
}

function randomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*?';
  const random = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(random, (n) => chars[n % chars.length]).join('');
}

@Component({
  selector: 'app-users',
  imports: [FormsModule, DatePipe, Icon, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class UsersPage {
  private readonly api = inject(UserService);
  private readonly store = inject(TaskStore); // shared toasts
  protected readonly auth = inject(AuthService);
  private readonly firstInput = viewChild<ElementRef<HTMLInputElement>>('firstInput');

  readonly users = signal<User[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly search = signal('');

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    if (!q) return this.users();
    return this.users().filter((u) => `${u.name} ${u.username} ${u.email}`.toLowerCase().includes(q));
  });
  readonly adminCount = computed(() => this.users().filter((u) => u.role === 'Admin').length);
  readonly employeeCount = computed(() => this.users().filter((u) => u.role === 'Employee').length);

  // ---- "Add employee" / "Edit user" dialog ---------------------------------
  readonly formOpen = signal(false);
  /** The account being edited, or null when adding a new employee. */
  readonly editing = signal<User | null>(null);
  readonly form = signal<NewEmployee>({ ...EMPTY });
  readonly errors = signal<Partial<Record<Field, string>>>({});
  readonly formError = signal('');
  readonly saving = signal(false);
  readonly showPassword = signal(false);
  readonly minPassword = MIN_PASSWORD;

  // ---- Deactivate / reactivate ---------------------------------------------
  /** The account awaiting "Deactivate?" confirmation. */
  readonly deactivateTarget = signal<User | null>(null);
  /** Id of the account whose status is being changed right now. */
  readonly statusBusy = signal<number | null>(null);

  // ---- Reset password ----------------------------------------------------------
  /** The account whose password is being reset. */
  readonly resetTarget = signal<User | null>(null);
  readonly newPassword = signal('');
  readonly resetError = signal('');
  readonly resetting = signal(false);
  private readonly resetInput = viewChild<ElementRef<HTMLInputElement>>('resetInput');

  constructor() {
    effect(() => {
      if (this.resetTarget()) this.resetInput()?.nativeElement.focus();
    });
    this.load();
    // Focus the first field once the dialog is on screen.
    effect(() => {
      if (this.formOpen()) this.firstInput()?.nativeElement.focus();
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.getUsers().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: (err) => {
        this.loadError.set(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  initials(u: User): string {
    return (
      u.name
        .split(/[\s._-]+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || '?'
    );
  }

  isMe(u: User): boolean {
    return u.username === this.auth.user()?.username;
  }

  openForm(): void {
    this.editing.set(null);
    this.form.set({ ...EMPTY });
    this.errors.set({});
    this.formError.set('');
    this.showPassword.set(false);
    this.formOpen.set(true);
  }

  openEdit(u: User): void {
    this.editing.set(u);
    this.form.set({ first_name: u.first_name, last_name: u.last_name, username: u.username, email: u.email, password: '' });
    this.errors.set({});
    this.formError.set('');
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (!this.saving()) this.formOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeForm();
    this.cancelDeactivate();
    this.closeReset();
  }

  // Deactivating locks someone out, so it asks first; reactivating is harmless and immediate.
  askDeactivate(u: User): void {
    this.deactivateTarget.set(u);
  }

  cancelDeactivate(): void {
    if (this.statusBusy() === null) this.deactivateTarget.set(null);
  }

  confirmDeactivate(): void {
    const u = this.deactivateTarget();
    if (u) this.setActive(u, false);
  }

  setActive(u: User, active: boolean): void {
    if (this.statusBusy() !== null) return;
    this.statusBusy.set(u.id);
    this.api.updateUser(u.id, { is_active: active }).subscribe({
      next: (saved) => {
        this.statusBusy.set(null);
        this.deactivateTarget.set(null);
        this.replace(saved);
        this.store.notify('success', active ? `${saved.name} can sign in again` : `${saved.name} has been deactivated`);
      },
      error: (err) => {
        this.statusBusy.set(null);
        this.deactivateTarget.set(null);
        this.store.notify('error', errorMessage(err));
      },
    });
  }

  openReset(u: User): void {
    this.resetTarget.set(u);
    this.newPassword.set('');
    this.resetError.set('');
    this.showPassword.set(false);
  }

  closeReset(): void {
    if (!this.resetting()) this.resetTarget.set(null);
  }

  setNewPassword(value: string): void {
    this.newPassword.set(value);
    this.resetError.set('');
  }

  generateNewPassword(): void {
    this.setNewPassword(randomPassword());
    this.showPassword.set(true);
  }

  submitReset(): void {
    const u = this.resetTarget();
    if (!u || this.resetting()) return;

    const problem = passwordProblem(this.newPassword());
    if (problem) {
      this.resetError.set(problem);
      this.resetInput()?.nativeElement.focus();
      return;
    }

    this.resetting.set(true);
    this.api.resetPassword(u.id, this.newPassword()).subscribe({
      next: () => {
        this.resetting.set(false);
        this.resetTarget.set(null);
        if (this.isMe(u)) {
          // My own tokens were tied to the old password, so sign in again with the new one.
          this.auth.expire('Your password was changed. Sign in with your new password.');
        } else {
          this.store.notify('success', `Password reset for ${u.name}. Share the new password with them.`);
        }
      },
      error: (err) => {
        this.resetting.set(false);
        const field = err instanceof HttpErrorResponse ? err.error?.errors?.password : null;
        this.resetError.set(field ? (Array.isArray(field) ? field.join(' ') : String(field)) : errorMessage(err));
        this.resetInput()?.nativeElement.focus();
      },
    });
  }

  private replace(saved: User): void {
    this.users.update((list) => list.map((x) => (x.id === saved.id ? saved : x)));
  }

  update(field: Field, value: string): void {
    this.form.update((f) => ({ ...f, [field]: value }));
    if (this.errors()[field]) this.errors.update((e) => ({ ...e, [field]: '' }));
  }

  /** A random password the admin can hand to the new employee (shown so it can be copied). */
  generatePassword(): void {
    this.update('password', randomPassword());
    this.showPassword.set(true);
  }

  submit(): void {
    if (this.saving()) return;
    this.formError.set('');
    if (!this.validate()) return;

    const f = this.form();
    const data: NewEmployee = {
      first_name: f.first_name.trim(),
      last_name: f.last_name.trim(),
      username: f.username.trim(),
      email: f.email.trim(),
      password: f.password,
    };

    const editing = this.editing();
    if (editing) {
      this.saving.set(true);
      this.api.updateUser(editing.id, { first_name: data.first_name, last_name: data.last_name, email: data.email }).subscribe({
        next: (user) => {
          this.saving.set(false);
          this.formOpen.set(false);
          this.replace(user);
          // Keep the name in the top bar in step when admins edit themselves.
          if (this.isMe(user)) this.auth.updateUser({ name: user.name, email: user.email });
          this.store.notify('success', `${user.name} updated`);
        },
        error: (err) => {
          this.saving.set(false);
          this.showServerErrors(err);
        },
      });
      return;
    }

    this.saving.set(true);
    this.api.createEmployee(data).subscribe({
      next: (user) => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.users.update((list) => [user, ...list]);
        this.store.notify('success', `${user.name} can now sign in as “${user.username}”`);
      },
      error: (err) => {
        this.saving.set(false);
        this.showServerErrors(err); // keep the dialog open, preserve input
      },
    });
  }

  private validate(): boolean {
    const f = this.form();
    const e: Partial<Record<Field, string>> = {};
    const username = f.username.trim();
    const email = f.email.trim();

    const adding = !this.editing(); // username and password are only set when adding

    if (!adding) { /* username is fixed */ }
    else if (!username) e.username = 'Username is required.';
    else if (!/^[\w.@+-]+$/u.test(username)) e.username = 'Use only letters, numbers and @ . + - _ (no spaces).';

    if (!email) e.email = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'Enter a valid email address.';

    if (!adding) { /* password is not changed here */ }
    else if (passwordProblem(f.password)) e.password = passwordProblem(f.password);

    this.errors.set(e);
    const first = FIELDS.find((k) => e[k]);
    if (first) document.getElementById(`uf-${first}`)?.focus();
    return !first;
  }

  /** Put the server's per-field messages next to their fields; anything else goes in the banner. */
  private showServerErrors(err: unknown): void {
    const body = err instanceof HttpErrorResponse ? err.error?.errors : null;
    const e: Partial<Record<Field, string>> = {};
    if (body && typeof body === 'object') {
      for (const k of FIELDS) {
        const v = (body as Record<string, unknown>)[k];
        if (v) e[k] = Array.isArray(v) ? v.join(' ') : String(v);
      }
    }
    this.errors.set(e);
    const first = FIELDS.find((k) => e[k]);
    if (first) document.getElementById(`uf-${first}`)?.focus();
    else this.formError.set(errorMessage(err));
  }
}
