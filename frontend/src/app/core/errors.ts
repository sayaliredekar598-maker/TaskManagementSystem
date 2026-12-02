import { HttpErrorResponse } from '@angular/common/http';

export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Cannot reach the server. Is the backend running?';
    const message = error.error?.message;
    if (typeof message === 'string' && message) return message;
  }
  return 'Something went wrong. Please try again.';
}
