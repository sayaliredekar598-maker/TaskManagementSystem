import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { TaskService } from './task.service';

describe('TaskService', () => {
  let service: TaskService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TaskService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('omits empty filters', () => {
    service.getTasks({ priority: 'High', search: ' q ', ordering: 'title' }).subscribe();
    const req = http.expectOne((r) => r.url === environment.apiUrl);
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.get('priority')).toBe('High');
    expect(req.request.params.get('search')).toBe('q');
    expect(req.request.params.get('ordering')).toBe('title');
  });

  it('uses PUT for updates and DELETE for removal', () => {
    service.updateTask(3, {} as never).subscribe();
    expect(http.expectOne(`${environment.apiUrl}3/`).request.method).toBe('PUT');
    service.deleteTask(3).subscribe();
    expect(http.expectOne(`${environment.apiUrl}3/`).request.method).toBe('DELETE');
  });
});
