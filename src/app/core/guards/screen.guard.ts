import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { AppScreenKey } from '../models/app-config.model';
import { AppConfigService } from '../services/app-config.service';
import { AuthService } from '../services/auth.service';

interface FallbackRoute {
  route: string;
  screen?: AppScreenKey;
  adminOnly?: boolean;
}

const FALLBACK_ROUTES: FallbackRoute[] = [
  { route: '/dashboard', screen: 'dashboard', adminOnly: true },
  { route: '/applications', screen: 'applications', adminOnly: true },
  { route: '/configuration', screen: 'appConfiguration', adminOnly: true },
  { route: '/users', screen: 'users', adminOnly: true },
  { route: '/github', screen: 'github', adminOnly: true },
];

/**
 * Ensures app configuration is loaded, then blocks navigation (including direct URL access)
 * to screens disabled in `config.screens`.
 */
export function screenGuard(screen: AppScreenKey): CanActivateFn {
  return () => {
    const appConfigService = inject(AppConfigService);
    const authService = inject(AuthService);
    const router = inject(Router);

    return appConfigService.loadConfig().pipe(
      map(() => {
        if (screen === 'dashboard' && !authService.isAdmin()) {
          return true;
        }

        if (appConfigService.isScreenEnabled(screen)) {
          return true;
        }

        const fallback = FALLBACK_ROUTES.find(
          (item) =>
            (!item.screen || appConfigService.isScreenEnabled(item.screen)) &&
            (!item.adminOnly || authService.isAdmin()),
        );

        return fallback ? router.createUrlTree([fallback.route]) : false;
      }),
    );
  };
}
