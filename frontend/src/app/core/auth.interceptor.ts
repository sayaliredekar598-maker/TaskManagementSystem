import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Sends the access token with every API call. When the server answers 401 (token expired)
 * it fetches a new one with the refresh token and repeats the call once; if that fails too
 * the user is signed out and sent to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!req.url.startsWith(environment.apiRoot) || req.url === auth.loginUrl || req.url === auth.refreshUrl) {
    return next(req);
  }

  const withToken = (token: string | null): HttpRequest<unknown> =>
    token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(withToken(auth.accessToken())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) return throwError(() => error);

      return auth.refresh().pipe(
        catchError((refreshError: unknown) => {
          // Only a rejected refresh token ends the session; a network blip must not sign anyone out.
          if (!(refreshError instanceof HttpErrorResponse) || refreshError.status === 400 || refreshError.status === 401) {
            auth.expire();
          }
          return throwError(() => error);
        }),
        switchMap((token) =>
          next(withToken(token)).pipe(
            catchError((retryError: unknown) => {
              // Still refused with a brand-new token: the account itself is no longer accepted.
              if (retryError instanceof HttpErrorResponse && retryError.status === 401) auth.expire();
              return throwError(() => retryError);
            }),
          ),
        ),
      );
    }),
  );
};
