import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { Icon } from '../../components/icon/icon';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { ThemeService } from '../../core/theme.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class LoginPage implements AfterViewInit {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly usernameInput = viewChild<ElementRef<HTMLInputElement>>('usernameInput');
  private readonly passwordInput = viewChild<ElementRef<HTMLInputElement>>('passwordInput');

  readonly username = signal('');
  readonly password = signal('');
  readonly remember = signal(true);
  readonly showPassword = signal(false);
  readonly capsLock = signal(false);
  readonly submitting = signal(false);
  /** Per-field messages appear only after the first submit attempt. */
  readonly submitted = signal(false);
  readonly error = signal('');

  ngAfterViewInit(): void {
    this.usernameInput()?.nativeElement.focus();
  }

  usernameError(): string {
    return this.submitted() && !this.username().trim() ? 'Enter your username.' : '';
  }

  passwordError(): string {
    return this.submitted() && !this.password() ? 'Enter your password.' : '';
  }

  onKey(e: KeyboardEvent): void {
    this.capsLock.set(!!e.getModifierState?.('CapsLock'));
  }

  submit(): void {
    if (this.submitting()) return;
    this.submitted.set(true);
    this.error.set('');

    if (this.usernameError()) return this.usernameInput()?.nativeElement.focus();
    if (this.passwordError()) return this.passwordInput()?.nativeElement.focus();

    this.submitting.set(true);
    this.auth.login(this.username(), this.password(), this.remember()).subscribe({
      next: () => void this.router.navigateByUrl(this.returnUrl()),
      error: (err) => {
        this.submitting.set(false);
        this.error.set(errorMessage(err));
        // Wrong credentials: clear the password and let the user retype it straight away.
        this.password.set('');
        this.submitted.set(false);
        this.passwordInput()?.nativeElement.focus();
      },
    });
  }

  /** Where the user was heading before being asked to sign in (same-app paths only). */
  private returnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    return url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login') ? url : '/';
  }
}
