
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ContactService } from '../../services/contact.service';
import { Contact, Lead } from '../../models/contact.model';

@Component({
  selector: 'app-leads',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './leads.html',
  styleUrl: './leads.css',
})
export class LeadsPage {
  private readonly contactService = inject(ContactService);

  readonly leads = signal<Lead[]>([]);
  readonly contacts = signal<Contact[]>([]);
  readonly loading = signal(true);
  readonly searchText = signal('');
  readonly selectedStatus = signal('All');
  readonly error = signal('');

  readonly toastMessage = signal('');
  readonly toastType = signal<'success' | 'error'>('success');

  readonly showForm = signal(false);
  readonly editingLeadId = signal<number | null>(null);
  readonly saving = signal(false);

  readonly statuses = [
    'New',
    'Contacted',
    'Interested',
    'Qualified',
    'Converted',
    'Lost',
  ];

  leadForm: {
    contact: number;
    status: Lead['status'];
    source: string;
    assigned_to: string;
    follow_up_date: string;
    notes: string;
  } = {
    contact: 0,
    status: 'New',
    source: '',
    assigned_to: '',
    follow_up_date: '',
    notes: '',
  };

  readonly totalLeads = computed(() => this.leads().length);
  readonly newLeads = computed(() => this.leads().filter(lead => lead.status === 'New').length);
  readonly contactedLeads = computed(() => this.leads().filter(lead => lead.status === 'Contacted').length);
  readonly interestedLeads = computed(() => this.leads().filter(lead => lead.status === 'Interested').length);
  readonly qualifiedLeads = computed(() => this.leads().filter(lead => lead.status === 'Qualified').length);
  readonly convertedLeads = computed(() => this.leads().filter(lead => lead.status === 'Converted').length);
  readonly lostLeads = computed(() => this.leads().filter(lead => lead.status === 'Lost').length);

  readonly filteredLeads = computed(() => {
    const search = this.searchText().toLowerCase().trim();
    const status = this.selectedStatus();

    return this.leads().filter((lead) => {
      const matchesSearch =
        (lead.contact_name || '').toLowerCase().includes(search) ||
        (lead.source || '').toLowerCase().includes(search);

      const matchesStatus =
        status === 'All' || lead.status === status;

      return matchesSearch && matchesStatus;
    });
  });

  constructor() {
    this.loadData();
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

  loadData(): void {
    this.loading.set(true);
    this.error.set('');

    this.contactService.getLeads().subscribe({
      next: (data) => {
        this.leads.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load leads.');
        this.loading.set(false);
      },
    });

    this.contactService.getContacts().subscribe({
      next: (data) => this.contacts.set(data),
      error: () => this.error.set('Unable to load contacts.'),
    });
  }

  openForm(): void {
    this.editingLeadId.set(null);
    this.resetForm();
    this.showForm.set(true);
  }

  editLead(lead: Lead): void {
    this.editingLeadId.set(lead.id);

    this.leadForm = {
      contact: lead.contact,
      status: lead.status,
      source: lead.source || '',
      assigned_to: lead.assigned_to || '',
      follow_up_date: lead.follow_up_date || '',
      notes: lead.notes || '',
    };

    this.showForm.set(true);
  }

  deleteLead(lead: Lead): void {
    if (!confirm('Are you sure you want to delete this lead?')) {
      return;
    }

    this.contactService.deleteLead(lead.id).subscribe({
      next: () => {
        this.leads.update(list =>
          list.filter(item => item.id !== lead.id)
        );

        this.showToast('Lead deleted successfully!');
      },
      error: () => {
        this.error.set('Unable to delete lead.');
        this.showToast('Unable to delete lead!', 'error');
      },
    });
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingLeadId.set(null);
    this.resetForm();
  }

  resetForm(): void {
    this.leadForm = {
      contact: 0,
      status: 'New',
      source: '',
      assigned_to: '',
      follow_up_date: '',
      notes: '',
    };
  }

  saveLead(): void {
    if (!this.leadForm.contact) {
      this.error.set('Please select a contact.');
      this.showToast('Please select a contact!', 'error');
      return;
    }

    this.saving.set(true);
    this.error.set('');

    const id = this.editingLeadId();

    const request = id
      ? this.contactService.updateLead(id, this.leadForm)
      : this.contactService.createLead(this.leadForm);

    request.subscribe({
      next: (savedLead) => {
        if (id) {
          this.leads.update(list =>
            list.map(lead => lead.id === id ? savedLead : lead)
          );
        } else {
          this.leads.update(list => [...list, savedLead]);
        }

        this.saving.set(false);
        this.closeForm();

        this.showToast(
          id
            ? 'Lead updated successfully!'
            : 'Lead added successfully!'
        );
      },
      error: () => {
        this.error.set('Unable to save lead. Please try again.');
        this.showToast('Unable to save lead!', 'error');
        this.saving.set(false);
      },
    });
  }
}
