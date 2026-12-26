import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.currentUser();
  if (user) {
    return user.role === 'admin' ? true : router.createUrlTree(['/home']);
  }

  return authService.loadCurrentUser().pipe(
    map((loaded) =>
      loaded.role === 'admin' ? true : router.createUrlTree(['/home']),
    ),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};
