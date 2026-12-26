import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';

import { GLOBAL_LOADER_MESSAGE, SKIP_GLOBAL_LOADER } from './loader-context';
import { LoaderService } from '../services/loader.service';

export const loaderInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_GLOBAL_LOADER)) {
    return next(req);
  }

  const loaderService = inject(LoaderService);
  const requestId = loaderService.startRequest(req.context.get(GLOBAL_LOADER_MESSAGE));

  return next(req).pipe(finalize(() => loaderService.stopRequest(requestId)));
};
