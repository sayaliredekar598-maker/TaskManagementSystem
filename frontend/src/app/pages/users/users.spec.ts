import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TaskStore } from '../../core/task.store';
import { environment } from '../../../environments/environment';
import { UsersPage } from './users';

const url = `${environment.apiRoot}accounts/users/`;
const user = (over = {}) => ({
  id: 1, username: 'boss', name: 'Asha Rao', first_name: 'Asha', last_name: 'Rao', email: 'asha@example.com',
  role: 'Admin', is_active: true, date_joined: '2026-11-01T10:00:00Z', ...over,
});
const maya = user({ id: 2, username: 'maya', name: 'maya', first_name: '', last_name: '', email: 'maya@example.com', role: 'Employee', is_active: false });

describe('UsersPage', () => {
  let fixture: ComponentFixture<UsersPage>;
  let el: HTMLElement;
  let http: HttpTestingController;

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
  const openForm = async () => {
    (el.querySelector('.btn-add') as HTMLButtonElement).click();
    await settle();
  };
  const fill = () => {
    type('#uf-first_name', ' Daniel ');
    type('#uf-last_name', 'Cho');
    type('#uf-username', 'dan');
    type('#uf-email', 'dan@example.com');
    type('#uf-password', 'S3cret-pass!');
  };

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsersPage);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const loaded = async (list = [maya, user()]) => {
    http.expectOne(url).flush(list);
    await settle();
  };

  it('lists users with role and status, and filters by search', async () => {
    await loaded();
    const rows = [...el.querySelectorAll('tbody tr')].map((r) => r.textContent!.replace(/\s+/g, ' '));
    expect(rows.length).toBe(2);
    expect(rows[0]).toContain('@maya');
    expect(rows[0]).toContain('Employee');
    expect(rows[0]).toContain('Inactive');
    expect(rows[1]).toContain('Asha Rao');
    expect(rows[1]).toContain('Admin');
    expect(el.querySelector('.summary')?.textContent).toMatch(/1 employee\s*·\s*1 admin/);

    type('.search input', 'ASHA');
    await settle();
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    type('.search input', 'nobody');
    await settle();
    expect(el.querySelector('.empty')?.textContent).toContain('No users match');
  });

  it('offers a retry when the list cannot be loaded', async () => {
    http.expectOne(url).flush({ message: 'Only Admin can manage users.' }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(el.querySelector('app-error-state')?.textContent).toContain('Only Admin can manage users.');
    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    await loaded();
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('validates the form before calling the server', async () => {
    await loaded();
    await openForm();
    await submit();
    expect(el.querySelector('#uf-username-msg')?.textContent).toContain('Username is required');
    expect(el.querySelector('#uf-email-msg')?.textContent).toContain('Email is required');
    expect(el.querySelector('#uf-password-msg')?.textContent).toContain('Password is required');

    type('#uf-username', 'has space');
    type('#uf-email', 'nope');
    type('#uf-password', '1234567');
    await submit();
    expect(el.querySelector('#uf-username-msg')?.textContent).toContain('no spaces');
    expect(el.querySelector('#uf-email-msg')?.textContent).toContain('valid email');
    expect(el.querySelector('#uf-password-msg')?.textContent).toContain('at least 8');
    http.expectNone((r) => r.method === 'POST');
  });

  it('creates an employee, adds them to the list and confirms', async () => {
    await loaded();
    await openForm();
    fill();
    await submit();

    const req = http.expectOne((r) => r.method === 'POST' && r.url === url);
    expect(req.request.body).toEqual({
      first_name: 'Daniel', last_name: 'Cho', username: 'dan', email: 'dan@example.com', password: 'S3cret-pass!',
    });
    req.flush(user({ id: 3, username: 'dan', name: 'Daniel Cho', email: 'dan@example.com', role: 'Employee' }), { status: 201, statusText: 'Created' });
    await settle();

    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('tbody tr')?.textContent).toContain('Daniel Cho');
    expect(el.querySelectorAll('tbody tr').length).toBe(3);
    expect(TestBed.inject(TaskStore).toasts()[0].text).toContain('Daniel Cho can now sign in');
  });

  it('shows server errors on their fields and keeps what was typed', async () => {
    await loaded();
    await openForm();
    fill();
    await submit();
    http.expectOne((r) => r.method === 'POST').flush(
      { success: false, message: 'Username already exists.', errors: { username: ['Username already exists.'] } },
      { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(el.querySelector('#uf-username-msg')?.textContent).toContain('Username already exists.');
    expect((el.querySelector('#uf-email') as HTMLInputElement).value).toBe('dan@example.com');
    expect((el.querySelector('form [type=submit]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('generates a visible password that passes validation', async () => {
    await loaded();
    await openForm();
    (el.querySelector('.pw-row .btn') as HTMLButtonElement).click();
    await settle();
    const input = el.querySelector('#uf-password') as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input.value.length).toBe(14);
  });

  // ---- edit / deactivate ----------------------------------------------------
  const row = (i: number) => el.querySelectorAll('tbody tr')[i] as HTMLElement;
  const active = user({ id: 2, username: 'maya', name: 'maya', first_name: '', last_name: '', email: 'maya@example.com', role: 'Employee' });

  it('edits name and email without touching username or password', async () => {
    await loaded([active, user()]);
    (row(0).querySelector('.icon-btn') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('#uf-heading')?.textContent).toContain('Edit user');
    expect((el.querySelector('#uf-username') as HTMLInputElement).disabled).toBe(true);
    expect((el.querySelector('#uf-username') as HTMLInputElement).value).toBe('maya');
    expect(el.querySelector('#uf-password')).toBeNull();

    type('#uf-first_name', 'Maya');
    type('#uf-last_name', 'Patel');
    type('#uf-email', 'maya.p@example.com');
    await submit();

    const req = http.expectOne((r) => r.method === 'PATCH' && r.url === `${url}2/`);
    expect(req.request.body).toEqual({ first_name: 'Maya', last_name: 'Patel', email: 'maya.p@example.com' });
    req.flush({ ...active, name: 'Maya Patel', first_name: 'Maya', last_name: 'Patel', email: 'maya.p@example.com' });
    await settle();

    expect(el.querySelector('form')).toBeNull();
    expect(row(0).textContent).toContain('Maya Patel');
    expect(row(0).textContent).toContain('maya.p@example.com');
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('shows a rejected edit on the field and keeps the dialog open', async () => {
    await loaded([active, user()]);
    (row(0).querySelector('.icon-btn') as HTMLButtonElement).click();
    await settle();
    type('#uf-email', 'asha@example.com');
    await submit();
    http.expectOne((r) => r.method === 'PATCH').flush(
      { message: 'An account with this email already exists.', errors: { email: ['An account with this email already exists.'] } },
      { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('#uf-email-msg')?.textContent).toContain('already exists');
    expect(el.querySelector('form')).toBeTruthy();
  });

  it('asks before deactivating, then marks the user inactive', async () => {
    await loaded([active, user()]);
    (row(0).querySelector('.status-btn') as HTMLButtonElement).click();
    await settle();
    const dialog = el.querySelector('[role=alertdialog]') as HTMLElement;
    expect(dialog.textContent).toContain('Deactivate maya?');
    http.expectNone((r) => r.method === 'PATCH'); // nothing happens until confirmed

    (dialog.querySelector('.btn-danger') as HTMLButtonElement).click();
    const req = http.expectOne((r) => r.method === 'PATCH' && r.url === `${url}2/`);
    expect(req.request.body).toEqual({ is_active: false });
    req.flush({ ...active, is_active: false });
    await settle();

    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(row(0).textContent).toContain('Inactive');
    expect(row(0).querySelector('.status-btn')?.textContent).toContain('Reactivate');
    expect(TestBed.inject(TaskStore).toasts().at(-1)?.text).toBe('maya has been deactivated');
  });

  it('cancelling the confirmation changes nothing', async () => {
    await loaded([active, user()]);
    (row(0).querySelector('.status-btn') as HTMLButtonElement).click();
    await settle();
    (el.querySelector('[role=alertdialog] .btn-secondary') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(row(0).textContent).toContain('Active');
  });

  it('reactivates straight away and reports a failure without changing the row', async () => {
    await loaded(); // maya is inactive here
    (row(0).querySelector('.status-btn') as HTMLButtonElement).click();
    const req = http.expectOne((r) => r.method === 'PATCH');
    expect(req.request.body).toEqual({ is_active: true });
    req.flush({ message: 'Server said no.' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(row(0).textContent).toContain('Inactive');
    expect(TestBed.inject(TaskStore).toasts().at(-1)).toMatchObject({ kind: 'error', text: 'Server said no.' });

    (row(0).querySelector('.status-btn') as HTMLButtonElement).click();
    http.expectOne((r) => r.method === 'PATCH').flush({ ...maya, is_active: true });
    await settle();
    expect(row(0).textContent).toContain('Active');
    expect(row(0).querySelector('.status-btn')?.textContent).toContain('Deactivate');
  });

  it('offers no deactivate button on your own account', async () => {
    localStorage.setItem('taskflow-auth', JSON.stringify({ access: 'a', refresh: 'r', user: { username: 'boss', name: 'Asha Rao', email: '', role: 'Admin' } }));
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsersPage);
    el = fixture.nativeElement;
    fixture.detectChanges();
    await loaded([active, user()]);
    expect(row(0).querySelector('.status-btn')).toBeTruthy();
    expect(row(1).querySelector('.status-btn')).toBeNull();
    expect(row(1).querySelector('.icon-btn')).toBeTruthy(); // can still edit yourself
  });

  // ---- reset password ---------------------------------------------------------
  const openReset = async (i: number) => {
    (row(i).querySelectorAll('.icon-btn')[1] as HTMLButtonElement).click();
    await settle();
  };
  const submitReset = async () => {
    (el.querySelector('form[aria-labelledby=rp-title]') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle();
  };

  it('resets a password after checking it locally', async () => {
    await loaded([active, user()]);
    await openReset(0);
    expect(el.querySelector('form[aria-labelledby=rp-title]')?.textContent).toContain('@maya');

    await submitReset();
    expect(el.querySelector('#rp-password-msg')?.textContent).toContain('Password is required');
    type('#rp-password', '1234567');
    await submitReset();
    expect(el.querySelector('#rp-password-msg')?.textContent).toContain('at least 8');
    http.expectNone((r) => r.method === 'POST');

    type('#rp-password', 'N3w-secret-pass');
    await submitReset();
    const req = http.expectOne((r) => r.method === 'POST' && r.url === `${url}2/reset-password/`);
    expect(req.request.body).toEqual({ password: 'N3w-secret-pass' });
    req.flush({ success: true, message: 'Password has been reset.' });
    await settle();

    expect(el.querySelector('#rp-password')).toBeNull();
    expect(TestBed.inject(TaskStore).toasts().at(-1)?.text).toContain('Password reset for maya');
  });

  it('shows why the server refused a new password and keeps the dialog open', async () => {
    await loaded([active, user()]);
    await openReset(0);
    type('#rp-password', 'password1');
    await submitReset();
    http.expectOne((r) => r.method === 'POST').flush(
      { message: 'This password is too common.', errors: { password: ['This password is too common.'] } },
      { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('#rp-password-msg')?.textContent).toContain('too common');
    expect((el.querySelector('#rp-password') as HTMLInputElement).value).toBe('password1');
  });

  it('generates a visible password in the reset dialog', async () => {
    await loaded([active, user()]);
    await openReset(0);
    (el.querySelector('form[aria-labelledby=rp-title] .pw-row .btn') as HTMLButtonElement).click();
    await settle();
    const input = el.querySelector('#rp-password') as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input.value.length).toBe(14);
  });
});
