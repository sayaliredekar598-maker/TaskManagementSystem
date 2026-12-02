import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '../../environments/environment';
import { adminGuard, authGuard, guestGuard } from './auth.guard';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

@Component({ template: '' })
class Blank {}

const KEY = 'taskflow-auth';
const user = { username: 'maya', name: 'Maya Patel', email: 'maya@example.com', role: 'Employee' as const };
const session = (over = {}) => JSON.stringify({ access: 'a1', refresh: 'r1', user, ...over });

describe('Auth', () => {
  let http: HttpClient;
  let ctl: HttpTestingController;
  let router: Router;
  const auth = () => TestBed.inject(AuthService);

  const setup = () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: Blank, canActivate: [guestGuard] },
          { path: 'tasks', component: Blank, canActivate: [authGuard] },
          { path: 'users', component: Blank, canActivate: [authGuard, adminGuard] },
          { path: '', pathMatch: 'full', component: Blank, canActivate: [authGuard] },
        ]),
      ],
    });
    http = TestBed.inject(HttpClient);
    ctl = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => ctl.verify());

  it('signs in, remembers the session where asked, and signs out', async () => {
    setup();
    expect(auth().isAuthenticated()).toBe(false);

    auth().login('  maya ', 'pw', false).subscribe();
    const req = ctl.expectOne(auth().loginUrl);
    expect(req.request.body).toEqual({ username: 'maya', password: 'pw' });
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ ...user, access: 'a1', refresh: 'r1' });

    expect(auth().user()).toEqual(user);
    expect(auth().initials()).toBe('MP');
    expect(sessionStorage.getItem(KEY)).toContain('"a1"'); // not remembered -> ends with the tab
    expect(localStorage.getItem(KEY)).toBeNull();

    auth().logout();
    expect(auth().isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('restores a remembered session and sends the token to the API only', () => {
    localStorage.setItem(KEY, session());
    setup();
    expect(auth().user()?.username).toBe('maya');

    http.get(environment.apiUrl).subscribe();
    expect(ctl.expectOne(environment.apiUrl).request.headers.get('Authorization')).toBe('Bearer a1');

    http.get('https://example.com/x').subscribe();
    expect(ctl.expectOne('https://example.com/x').request.headers.has('Authorization')).toBe(false);
  });

  it('refreshes an expired token once for parallel calls and repeats them', () => {
    localStorage.setItem(KEY, session());
    setup();
    const got: unknown[] = [];
    http.get(environment.apiUrl).subscribe((r) => got.push(r));
    http.get(`${environment.apiUrl}summary/`).subscribe((r) => got.push(r));

    ctl.match((r) => r.url.startsWith(environment.apiUrl)).forEach((r) =>
      r.flush({ message: 'expired' }, { status: 401, statusText: 'Unauthorized' }));

    const refresh = ctl.expectOne(auth().refreshUrl); // exactly one refresh for both calls
    expect(refresh.request.body).toEqual({ refresh: 'r1' });
    refresh.flush({ access: 'a2' });

    const retried = ctl.match((r) => r.url.startsWith(environment.apiUrl));
    expect(retried.map((r) => r.request.headers.get('Authorization'))).toEqual(['Bearer a2', 'Bearer a2']);
    retried.forEach((r) => r.flush('ok'));
    expect(got).toEqual(['ok', 'ok']);
    expect(localStorage.getItem(KEY)).toContain('"a2"');
  });

  it('signs out and returns to the page afterwards when the refresh token is rejected', async () => {
    localStorage.setItem(KEY, session());
    setup();
    await router.navigateByUrl('/tasks');

    let failed = false;
    http.get(environment.apiUrl).subscribe({ error: () => (failed = true) });
    ctl.expectOne(environment.apiUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    ctl.expectOne(auth().refreshUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    await new Promise((r) => setTimeout(r));

    expect(failed).toBe(true);
    expect(auth().isAuthenticated()).toBe(false);
    expect(auth().notice()).toContain('expired');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(router.url).toBe('/login?returnUrl=%2Ftasks');
  });

  it('signs out when the call is still refused after a successful refresh', async () => {
    localStorage.setItem(KEY, session());
    setup();
    http.get(environment.apiUrl).subscribe({ error: () => undefined });
    ctl.expectOne(environment.apiUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    ctl.expectOne(auth().refreshUrl).flush({ access: 'a2' });
    ctl.expectOne(environment.apiUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    await new Promise((r) => setTimeout(r));
    expect(auth().isAuthenticated()).toBe(false);
    expect(router.url).toBe('/login');
  });

  it('stays signed in when the refresh fails only because the server is unreachable', () => {
    localStorage.setItem(KEY, session());
    setup();
    http.get(environment.apiUrl).subscribe({ error: () => undefined });
    ctl.expectOne(environment.apiUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    ctl.expectOne(auth().refreshUrl).error(new ProgressEvent('error'));
    expect(auth().isAuthenticated()).toBe(true);
  });

  it('guards pages when signed out and the login page when signed in', async () => {
    setup();
    await router.navigateByUrl('/tasks');
    expect(router.url).toBe('/login?returnUrl=%2Ftasks');
    await router.navigateByUrl('/');
    expect(router.url).toBe('/login');

    auth().login('maya', 'pw', true).subscribe();
    ctl.expectOne(auth().loginUrl).flush({ ...user, access: 'a1', refresh: 'r1' });
    await router.navigateByUrl('/tasks');
    expect(router.url).toBe('/tasks');
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/');
  });

  it('keeps employees off admin pages and lets admins in', async () => {
    localStorage.setItem(KEY, session());
    setup();
    await router.navigateByUrl('/users');
    expect(router.url).toBe('/');

    TestBed.resetTestingModule();
    localStorage.setItem(KEY, session({ user: { ...user, role: 'Admin' } }));
    setup();
    await router.navigateByUrl('/users');
    expect(router.url).toBe('/users');
  });
});
