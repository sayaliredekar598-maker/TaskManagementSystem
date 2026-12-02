import { Routes } from '@angular/router';

import { adminGuard, authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · TaskFlow',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'Dashboard · TaskFlow',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.DashboardPage),
  },
  {
    path: 'tasks',
    title: 'Tasks · TaskFlow',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/tasks/tasks').then((m) => m.TasksPage),
  },
  {
    path: 'contacts',
    title: 'Contacts · TaskFlow',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/contacts/contacts').then((m) => m.ContactsPage),
  },
  {
    path: 'leads',
    title: 'Leads · TaskFlow',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/leads/leads').then((m) => m.LeadsPage),
  },
  {
    path: 'users',
    title: 'Users · TaskFlow',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./pages/users/users').then((m) => m.UsersPage),
  },
  { path: '**', redirectTo: '' },
];
