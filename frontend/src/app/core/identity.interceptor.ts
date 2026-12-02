import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { environment } from '../../environments/environment';
import { IdentityService } from './identity.service';

/** Tells the API which browser made each change (the user comes from the auth token). */
export const identityInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiRoot)) return next(req);

  return next(req.clone({ setHeaders: { 'X-Client-Id': inject(IdentityService).clientId } }));
};
