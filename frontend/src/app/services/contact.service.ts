import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Contact, Lead } from '../models/contact.model';

@Injectable({
  providedIn: 'root',
})
export class ContactService {
  private readonly http = inject(HttpClient);

  private readonly contactUrl = `${environment.apiRoot}contacts/`;
  private readonly leadUrl = `${environment.apiRoot}contacts/leads/`;

  getContacts(): Observable<Contact[]> {
    return this.http.get<Contact[]>(this.contactUrl);
  }

  getContact(id: number): Observable<Contact> {
    return this.http.get<Contact>(`${this.contactUrl}${id}/`);
  }

  createContact(data: Partial<Contact>): Observable<Contact> {
    return this.http.post<Contact>(this.contactUrl, data);
  }

  updateContact(id: number, data: Partial<Contact>): Observable<Contact> {
    return this.http.put<Contact>(`${this.contactUrl}${id}/`, data);
  }

  deleteContact(id: number): Observable<void> {
    return this.http.delete<void>(`${this.contactUrl}${id}/`);
  }

  getLeads(): Observable<Lead[]> {
    return this.http.get<Lead[]>(this.leadUrl);
  }

  createLead(data: Partial<Lead>): Observable<Lead> {
    return this.http.post<Lead>(this.leadUrl, data);
  }
  updateLead(id: number, data: Partial<Lead>): Observable<Lead> {
  return this.http.put<Lead>(`${this.leadUrl}${id}/`, data);
}
deleteLead(id: number): Observable<void> {
  return this.http.delete<void>(`${this.leadUrl}${id}/`);
}
}