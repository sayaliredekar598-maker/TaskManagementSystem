import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { NewEmployee, User, UserChanges } from '../models/user.model';

/** User management (the API only answers Admins). */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiRoot}accounts/users/`;

  getUsers(): Observable<User[]> {
    return this.http.get<User[]>(this.url);
  }

  createEmployee(data: NewEmployee): Observable<User> {
    return this.http.post<User>(this.url, data);
  }

  /** Edit name/email, or deactivate / reactivate with `is_active`. */
  updateUser(id: number, changes: UserChanges): Observable<User> {
    return this.http.patch<User>(`${this.url}${id}/`, changes);
  }

  /** Set a new password for the account; sessions using the old one end immediately. */
  resetPassword(id: number, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}${id}/reset-password/`, { password });
  }
}
