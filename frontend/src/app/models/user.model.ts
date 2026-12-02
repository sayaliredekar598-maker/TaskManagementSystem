export interface User {
  id: number;
  username: string;
  /** Full name when the account has one, otherwise the username. */
  name: string;
  first_name: string;
  last_name: string;
  email: string;
  role: 'Admin' | 'Employee' | null;
  is_active: boolean;
  date_joined: string;
}

export interface NewEmployee {
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  password: string;
}

/** What an admin can change on an existing account (the username is fixed). */
export type UserChanges = Partial<Pick<User, 'first_name' | 'last_name' | 'email' | 'is_active'>>;
