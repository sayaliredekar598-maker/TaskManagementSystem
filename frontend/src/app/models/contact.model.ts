export interface Contact {
  id: number;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  created_at?: string;
  updated_at?: string;
}

export interface Lead {
  id: number;
  contact: number;
  contact_name?: string;
  status: 'New' | 'Contacted' | 'Interested' | 'Qualified' | 'Converted' | 'Lost';
  source: string;
  assigned_to: string;
  follow_up_date: string | null;
  notes: string;
  created_at?: string;
  updated_at?: string;
}