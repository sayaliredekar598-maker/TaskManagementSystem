import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { App } from './app';
import { authInterceptor } from './core/auth.interceptor';
import { identityInterceptor } from './core/identity.interceptor';
import { routes } from './app.routes';
import { environment } from '../environments/environment';

const task = (over = {}) => ({
  id: 1, title: 'Write docs', description: 'd', status: 'To Do', priority: 'High',
  assigned_to: 'Maya Lee', due_date: '2020-01-01', created_date: '2026-01-01T00:00:00Z',
  modified_date: '2026-01-01T00:00:00Z', is_deleted: false, ...over,
});
const summary = {
  total: 2, overdue: 1,
  by_status: [{ status: 'To Do', count: 1 }, { status: 'Done', count: 1 }],
  by_priority: [{ priority: 'High', count: 2 }],
};

describe('App', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  const lists = () => http.match((r) => r.url === environment.apiUrl && r.method === 'GET');
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };

  /** The "New task" button lives on the Tasks page; anywhere else the N shortcut opens the dialog. */
  const pressN = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));

  /** Answer the initial list/recent/summary requests the shell fires on start. */
  const flushInitial = async (tasks = [task()]) => {
    lists().forEach((r) => r.flush(tasks));
    http.expectOne((r) => r.url === `${environment.apiUrl}summary/`).flush(summary);
    http.expectOne((r) => r.url === `${environment.apiUrl}activity/`).flush({ latest: 0, results: [] });
    await settle();
  };

  beforeEach(async () => {
    localStorage.setItem('taskflow-auth', JSON.stringify({
      access: 'access-1', refresh: 'refresh-1',
      user: { username: 'tester', name: 'Tess Ter', email: 't@example.com', role: 'Employee' },
    }));
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(withInterceptors([identityInterceptor, authInterceptor])), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    await settle();
  });

  afterEach(() => {
    fixture.destroy(); // stops the polling timer
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sends the access token and shows who is signed in', async () => {
    const first = lists()[0];
    expect(first.request.headers.get('Authorization')).toBe('Bearer access-1');
    first.flush([task()]);
    await flushInitial();
    expect(el.querySelector('.user-chip')?.textContent).toContain('Tess Ter');
    expect(el.querySelector('.user-chip .avatar')?.textContent).toBe('TT');
  });

  it('signs out from the account menu and shows only the login page', async () => {
    await flushInitial();
    (el.querySelector('.user-chip') as HTMLButtonElement).click();
    await settle();
    (el.querySelector('.user-pop .menu-item') as HTMLButtonElement).click();
    await settle();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(localStorage.getItem('taskflow-auth')).toBeNull();
    expect(el.querySelector('.shell')).toBeNull();
    expect(el.querySelector('app-login h1')?.textContent).toContain('Sign in');
  });

  it('renders the dashboard with summary numbers and overdue count', async () => {
    await flushInitial();
    await settle();
    expect(el.querySelector('h1')?.textContent).toContain('Dashboard');
    const stats = el.querySelector('.stats')!.textContent!.replace(/\s+/g, ' ');
    expect(stats).toMatch(/Total tasks\s*2/);
    expect(stats).toMatch(/Overdue\s*1/);
    expect(el.querySelector('.recent-list')?.textContent).toContain('Write docs');
  });

  it('opens the create dialog and blocks a blank title without calling the API', async () => {
    await flushInitial();
    pressN();
    await settle();
    const form = el.querySelector('app-task-form form') as HTMLFormElement;
    expect(form).toBeTruthy();
    form.dispatchEvent(new Event('submit'));
    await settle();
    expect(el.querySelector('#tf-title-msg')?.textContent).toContain('required');
    expect(el.querySelector('#tf-title')?.getAttribute('aria-invalid')).toBe('true');
    http.expectNone((r) => r.method === 'POST');
  });

  it('creates a task and refreshes data', async () => {
    await flushInitial();
    pressN();
    await settle();
    const input = el.querySelector('#tf-title') as HTMLInputElement;
    input.value = '  New thing ';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('app-task-form form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const post = http.expectOne((r) => r.method === 'POST');
    expect(post.request.body.title).toBe('New thing');
    post.flush(task({ id: 2 }), { status: 201, statusText: 'Created' });
    await settle();
    expect(el.querySelector('app-task-form')).toBeNull();
    lists().forEach((r) => r.flush([]));
    http.expectOne((r) => r.url === `${environment.apiUrl}summary/`).flush(summary);
    await settle();
    expect(el.querySelector('.toast')?.textContent).toContain('Task created');
  });

  it('keeps the dialog open and shows the server message on a rejected save', async () => {
    await flushInitial();
    pressN();
    await settle();
    const input = el.querySelector('#tf-title') as HTMLInputElement;
    input.value = 'x';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('app-task-form form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http.expectOne((r) => r.method === 'POST')
      .flush({ message: 'Title is required and cannot be empty.' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('app-task-form .alert')?.textContent).toContain('Title is required');
  });

  it('opens the edit dialog from a recent task', async () => {
    await flushInitial();
    (el.querySelector('.recent-list .icon-btn') as HTMLButtonElement).click(); // edit opens form
    await settle();
    expect(el.querySelector('app-task-form')).toBeTruthy();
  });
});
