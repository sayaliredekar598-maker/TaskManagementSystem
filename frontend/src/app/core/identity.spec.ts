import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { IdentityService } from './identity.service';
import { identityInterceptor } from './identity.interceptor';

describe('Identity', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([identityInterceptor])), provideHttpClientTesting()],
    });
  });

  it('keeps a stable client id', () => {
    const id = TestBed.inject(IdentityService);
    expect(id.clientId).toBeTruthy();
    expect(localStorage.getItem('taskflow-client-id')).toBe(id.clientId);
  });

  it('sends the client id to the API only', () => {
    const id = TestBed.inject(IdentityService);
    const http = TestBed.inject(HttpClient);
    const ctl = TestBed.inject(HttpTestingController);

    http.get(`${environment.apiUrl}1/`).subscribe();
    expect(ctl.expectOne(`${environment.apiUrl}1/`).request.headers.get('X-Client-Id')).toBe(id.clientId);

    http.get('https://example.com/other').subscribe();
    expect(ctl.expectOne('https://example.com/other').request.headers.has('X-Client-Id')).toBe(false);
  });
});
