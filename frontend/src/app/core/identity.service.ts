import { Injectable } from '@angular/core';

const CLIENT_KEY = 'taskflow-client-id';

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable – the id lives in memory for this tab only */
  }
}

/**
 * Identifies this browser with a random client id. Who the user is comes from the login
 * (see AuthService); the id lets us tell "my own change" from "someone else's", so you are
 * never notified about what you just did yourself, even when signed in on two devices.
 */
@Injectable({ providedIn: 'root' })
export class IdentityService {
  readonly clientId = this.loadClientId();

  private loadClientId(): string {
    let id = read(CLIENT_KEY);
    if (!id) {
      id = crypto.randomUUID?.() ?? `c-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      write(CLIENT_KEY, id);
    }
    return id;
  }
}
