import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { describe, expect, it } from 'vitest';

import { AuthUser } from '../models/auth.model';
import { AuthService } from '../services/auth.service';
import { AppConfigService } from '../services/app-config.service';
import { adminGuard } from './admin.guard';

describe('adminGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: AppConfigService,
          useValue: { resetConfig: () => undefined },
        },
      ],
    });
  });

  function activateFor(role: AuthUser['role']): boolean | UrlTree {
    const authService = TestBed.inject(AuthService);
    authService.currentUser.set({
      id: 1,
      name: 'Test account',
      email: 'test@example.com',
      role,
      is_active: true,
    });

    return TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    ) as boolean | UrlTree;
  }

  it('allows Super Admin into the admin area', () => {
    expect(activateFor('super_admin')).toBe(true);
    expect(TestBed.inject(AuthService).isSuperAdmin()).toBe(true);
  });

  it('allows Admin into the admin area', () => {
    expect(activateFor('admin')).toBe(true);
    expect(TestBed.inject(AuthService).isSuperAdmin()).toBe(false);
  });

  it('redirects regular users away from the admin area', () => {
    const result = activateFor('user');

    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/home');
  });
});
