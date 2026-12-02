import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, map, shareReplay, tap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';

export interface AuthUser {
  username: string;
  /** Full name when the account has one, otherwise the username. */
  name: string;
  email: string;
  role: 'Admin' | 'Employee' | null;
}

interface Session {
  access: string;
  refresh: string;
  user: AuthUser;
}

type LoginResponse = AuthUser & { access: string; refresh: string };

const KEY = 'taskflow-auth';

function storages(): Storage[] {
  try {
    return [localStorage, sessionStorage];
  } catch {
    return []; // storage blocked – the session lives in memory for this tab only
  }
}

function readSession(): Session | null {
  for (const store of storages()) {
    try {
      const s = JSON.parse(store.getItem(KEY) ?? 'null') as Session | null;
      if (s?.access && s.refresh && s.user?.username) return s;
    } catch {
      /* corrupt entry – treat as signed out */
    }
  }
  return null;
}

/** Sign-in state: who the user is and the JWT pair that proves it to the API. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = signal<Session | null>(readSession());
  private refreshing?: Observable<string>;

  readonly loginUrl = `${environment.apiRoot}accounts/login/`;
  readonly refreshUrl = `${environment.apiRoot}accounts/token/refresh/`;

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'Admin');
  readonly initials = computed(
    () =>
      (this.user()?.name ?? '')
        .split(/[\s._-]+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || '?',
  );
  /** Shown once on the login page, e.g. after the session expired. */
  readonly notice = signal('');

  accessToken(): string | null {
    return this.session()?.access ?? null;
  }

  /** `remember` keeps the session after the browser closes; otherwise it ends with the tab. */
  login(username: string, password: string, remember: boolean): Observable<AuthUser> {
    return this.http.post<LoginResponse>(this.loginUrl, { username: username.trim(), password }).pipe(
      map(({ access, refresh, username, name, email, role }) => {
        const user: AuthUser = { username, name: name || username, email: email ?? '', role: role ?? null };
        this.store({ access, refresh, user }, remember);
        this.notice.set('');
        return user;
      }),
    );
  }

  /** Get a new access token. Concurrent callers share one request. */
  refresh(): Observable<string> {
    const current = this.session();
    if (!current) return throwError(() => new Error('Not signed in'));

    this.refreshing ??= this.http.post<{ access: string; refresh?: string }>(this.refreshUrl, { refresh: current.refresh }).pipe(
      tap((res) => {
        // Ignore the answer if the user signed out (or someone else signed in) meanwhile.
        if (this.session()?.refresh !== current.refresh) return;
        this.store({ ...current, access: res.access, refresh: res.refresh ?? current.refresh }, this.remembered());
      }),
      map((res) => res.access),
      finalize(() => (this.refreshing = undefined)),
      shareReplay(1),
    );
    return this.refreshing;
  }

  /** Update what we know about the signed-in user (e.g. after their name was edited). */
  updateUser(changes: Partial<AuthUser>): void {
    const current = this.session();
    if (current) this.store({ ...current, user: { ...current.user, ...changes } }, this.remembered());
  }

  logout(): void {
    this.clear();
    void this.router.navigate(['/login']);
  }

  /** The server no longer accepts our tokens: back to the login page, then return here. */
  expire(notice = 'Your session has expired. Please sign in again.'): void {
    if (!this.session()) return;
    this.clear();
    this.notice.set(notice);
    const url = this.router.url;
    void this.router.navigate(['/login'], { queryParams: url && url !== '/' && !url.startsWith('/login') ? { returnUrl: url } : {} });
  }

  private remembered(): boolean {
    try {
      return localStorage.getItem(KEY) !== null;
    } catch {
      return false;
    }
  }

  private store(session: Session, remember: boolean): void {
    this.session.set(session);
    for (const s of storages()) {
      try {
        s.removeItem(KEY);
      } catch {
        /* ignore */
      }
    }
    try {
      (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session));
    } catch {
      /* storage unavailable – signed in for this tab only */
    }
  }

  private clear(): void {
    this.session.set(null);
    for (const s of storages()) {
      try {
        s.removeItem(KEY);
      } catch {
        /* ignore */
      }
    }
  }
}
