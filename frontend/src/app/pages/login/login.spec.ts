import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { authInterceptor } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { LoginPage } from './login';

@Component({ template: '' })
class Blank {}

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let router: Router;
  let auth: AuthService;

  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  const type = (id: string, value: string) => {
    const input = el.querySelector(id) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle();
  };

  const create = async (url = '/login') => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: LoginPage }, { path: 'tasks', component: Blank }, { path: '', pathMatch: 'full', component: Blank }]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(LoginPage);
    el = fixture.nativeElement;
    await settle();
  };

  afterEach(() => http.verify());

  it('asks for both fields before calling the server', async () => {
    await create();
    await submit();
    expect(el.querySelector('#login-username-msg')?.textContent).toContain('Enter your username');
    expect(el.querySelector('#login-username')?.getAttribute('aria-invalid')).toBe('true');

    type('#login-username', 'maya');
    await submit();
    expect(el.querySelector('#login-password-msg')?.textContent).toContain('Enter your password');
    http.expectNone(auth.loginUrl);
  });

  it('signs in and goes to the dashboard', async () => {
    await create();
    type('#login-username', 'maya');
    type('#login-password', 'secret');
    await submit();
    expect((el.querySelector('.submit') as HTMLButtonElement).disabled).toBe(true);

    const req = http.expectOne(auth.loginUrl);
    expect(req.request.body).toEqual({ username: 'maya', password: 'secret' });
    req.flush({ username: 'maya', name: 'Maya Patel', email: '', role: 'Admin', access: 'a', refresh: 'r' });
    await settle();

    expect(auth.user()?.role).toBe('Admin');
    expect(localStorage.getItem('taskflow-auth')).toContain('"maya"'); // "keep me signed in" is on by default
    expect(router.url).toBe('/');
  });

  it('shows the server message, clears the password and lets the user retry', async () => {
    await create();
    type('#login-username', 'maya');
    type('#login-password', 'wrong');
    await submit();
    http.expectOne(auth.loginUrl).flush(
      { success: false, message: 'Invalid username or password.' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(el.querySelector('.alert')?.textContent).toContain('Invalid username or password.');
    expect((el.querySelector('#login-password') as HTMLInputElement).value).toBe('');
    expect((el.querySelector('.submit') as HTMLButtonElement).disabled).toBe(false);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('returns to the page the user wanted, but never to an outside address', async () => {
    await create('/login?returnUrl=%2Ftasks');
    type('#login-username', 'maya');
    type('#login-password', 'secret');
    await submit();
    http.expectOne(auth.loginUrl).flush({ username: 'maya', name: 'maya', email: '', role: 'Employee', access: 'a', refresh: 'r' });
    await settle();
    expect(router.url).toBe('/tasks');
  });

  it('ignores an external returnUrl', async () => {
    await create('/login?returnUrl=%2F%2Fevil.example');
    type('#login-username', 'maya');
    type('#login-password', 'secret');
    await submit();
    http.expectOne(auth.loginUrl).flush({ username: 'maya', name: 'maya', email: '', role: 'Employee', access: 'a', refresh: 'r' });
    await settle();
    expect(router.url).toBe('/');
  });

  it('toggles password visibility', async () => {
    await create();
    const input = el.querySelector('#login-password') as HTMLInputElement;
    expect(input.type).toBe('password');
    (el.querySelector('.toggle') as HTMLButtonElement).click();
    await settle();
    expect(input.type).toBe('text');
  });
});
