
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ContactService } from '../../services/contact.service';
import { Contact, Lead } from '../../models/contact.model';
import { LeadsPage } from '../leads/leads';

@Component({
  selector: 'app-contacts',
  imports: [FormsModule, LeadsPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './contacts.html',
  styleUrl: './contacts.css',
})
export class ContactsPage {
  private readonly contactService = inject(ContactService);

  readonly contacts = signal<Contact[]>([]);
  readonly leads = signal<Lead[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly toastMessage = signal('');
  readonly toastType = signal<'success' | 'error'>('success');

  readonly showForm = signal(false);
  readonly saving = signal(false);
  readonly editingContactId = signal<number | null>(null);

  contactForm = {
    name: '',
    email: '',
    phone: '',
    company: '',
    address: '',
  };

  readonly activeTab = signal<'contacts' | 'leads'>('contacts');

  readonly totalContacts = computed(() => this.contacts().length);
  readonly totalLeads = computed(() => this.leads().length);
  readonly newLeads = computed(() =>
    this.leads().filter((lead) => lead.status === 'New').length
  );
  readonly convertedLeads = computed(() =>
    this.leads().filter((lead) => lead.status === 'Converted').length
  );

  constructor() {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.error.set('');

    this.contactService.getContacts().subscribe({
      next: (data) => {
        this.contacts.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load contacts.');
        this.loading.set(false);
      },
    });

    this.contactService.getLeads().subscribe({
      next: (data) => this.leads.set(data),
      error: () => this.error.set('Unable to load leads.'),
    });
  }

  showToast(
    message: string,
    type: 'success' | 'error' = 'success'
  ): void {
    this.toastMessage.set(message);
    this.toastType.set(type);

    setTimeout(() => {
      this.toastMessage.set('');
    }, 3000);
  }

  openForm(): void {
    this.editingContactId.set(null);
    this.resetForm();
    this.showForm.set(true);
  }

  editContact(contact: Contact): void {
    this.editingContactId.set(contact.id);

    this.contactForm = {
      name: contact.name,
      email: contact.email || '',
      phone: contact.phone || '',
      company: contact.company || '',
      address: contact.address || '',
    };

    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingContactId.set(null);
    this.resetForm();
  }

  resetForm(): void {
    this.contactForm = {
      name: '',
      email: '',
      phone: '',
      company: '',
      address: '',
    };
  }

  saveContact(): void {
    this.saving.set(true);
    this.error.set('');

    const id = this.editingContactId();

    const request = id
      ? this.contactService.updateContact(id, this.contactForm)
      : this.contactService.createContact(this.contactForm);

    request.subscribe({
      next: (savedContact) => {
        if (id) {
          this.contacts.update((list) =>
            list.map((contact) =>
              contact.id === id ? savedContact : contact
            )
          );
        } else {
          this.contacts.update((list) => [...list, savedContact]);
        }

        this.saving.set(false);
        this.closeForm();

        this.showToast(
          id
            ? 'Contact updated successfully!'
            : 'Contact added successfully!'
        );
      },
      error: () => {
        this.error.set('Unable to save contact. Please try again.');
        this.showToast('Unable to save contact!', 'error');
        this.saving.set(false);
      },
    });
  }

  deleteContact(contact: Contact): void {
    if (!confirm(`Are you sure you want to delete ${contact.name}?`)) {
      return;
    }

    this.contactService.deleteContact(contact.id).subscribe({
      next: () => {
        this.contacts.update((list) =>
          list.filter((item) => item.id !== contact.id)
        );

        this.showToast('Contact deleted successfully!');
      },
      error: () => {
        this.error.set('Unable to delete contact.');
        this.showToast('Unable to delete contact!', 'error');
      },
    });
  }
}
