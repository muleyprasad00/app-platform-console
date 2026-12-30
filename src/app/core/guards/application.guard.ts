import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AppConfigService } from '../services/app-config.service';
import { AuthService } from '../services/auth.service';

export const applicationGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const appConfigService = inject(AppConfigService);
  const router = inject(Router);
  const appId = route.paramMap.get('appId');

  if (!authService.isSuperAdmin()) {
    return true;
  }
  const configuredDefault = appConfigService.defaultApplicationId();
  if (configuredDefault) {
    return appId === configuredDefault ? true : router.createUrlTree(['/home']);
  }
  return appConfigService.loadDefaultConfig().pipe(
    map(() => appId === appConfigService.defaultApplicationId()
      ? true
      : router.createUrlTree(['/home'])),
    catchError(() => of(router.createUrlTree(['/home']))),
  );
};
