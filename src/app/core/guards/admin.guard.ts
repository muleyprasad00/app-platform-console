import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { AuthService } from '../services/auth.service';
import { AppConfigService } from '../services/app-config.service';

export const adminGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const appConfigService = inject(AppConfigService);
  const router = inject(Router);

  const user = authService.currentUser();
  if (!user) {
    return authService.loadCurrentUser().pipe(
      switchMap((loaded) => canAccessPlatformRoute(appConfigService, loaded.role, state.url)),
      map((allowed) => (allowed ? true : router.createUrlTree(['/home']))),
      catchError(() => of(router.createUrlTree(['/login']))),
    );
  }

  return canAccessPlatformRoute(appConfigService, user.role, state.url).pipe(
    map((allowed) => (allowed ? true : router.createUrlTree(['/home']))),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};

function canAccessPlatformRoute(appConfigService: AppConfigService, role: string, url: string) {
  const check = () => {
    const config = appConfigService.defaultConfig();
    const route = url.split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, '');
    const navigationPath = config && appConfigService.findNavigationPath(config.navigation, route);
    return (
      !!navigationPath &&
      navigationPath.every((item) => item.visible !== false && item.roles?.includes(role))
    );
  };
  if (appConfigService.defaultConfig()) {
    return of(check());
  }
  return appConfigService.loadDefaultConfig().pipe(map(check));
}
