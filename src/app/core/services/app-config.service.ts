import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';

import {
  AppConfig,
  AppScreenKey,
  AppScreensConfig,
  DEFAULT_APP_CONFIG,
} from '../models/app-config.model';
import { ApplicationService } from './application.service';
import { AuthService } from './auth.service';

const PLATFORM_APP_ID = 'platform';

/**
 * Fetches and stores runtime UI configuration from `GET /applications/platform-console/config`.
 * Uses DEFAULT_APP_CONFIG (all screens enabled) if fetching fails or returns invalid data.
 */
@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private readonly applicationService = inject(ApplicationService);
  private readonly authService = inject(AuthService);

  private readonly configSignal = signal<AppConfig>(DEFAULT_APP_CONFIG);
  private loaded = false;
  private inFlight$: Observable<AppConfig> | null = null;

  readonly config = this.configSignal.asReadonly();

  /**
   * Loads app configuration once after authentication.
   * Reuses the cached configuration across navigations unless `force` is true.
   */
  loadConfig(force = false): Observable<AppConfig> {
    if (!this.authService.isAuthenticated()) {
      this.resetConfig();
      return of(DEFAULT_APP_CONFIG);
    }

    if (this.loaded && !force) {
      return of(this.configSignal());
    }

    if (this.inFlight$ && !force) {
      return this.inFlight$;
    }

    this.inFlight$ = this.applicationService.getConfig(PLATFORM_APP_ID).pipe(
      map((response) => this.normalizeConfig(response?.config)),
      catchError(() => of(DEFAULT_APP_CONFIG)),
      tap((config) => {
        this.configSignal.set(config);
        this.loaded = true;
      }),
      finalize(() => {
        this.inFlight$ = null;
      }),
      shareReplay(1),
    );

    return this.inFlight$;
  }

  /**
   * Clears cached configuration so the next authenticated session fetches fresh config.
   */
  resetConfig(): void {
    this.configSignal.set(DEFAULT_APP_CONFIG);
    this.loaded = false;
    this.inFlight$ = null;
  }

  /**
   * Returns whether the given screen is enabled in the stored configuration.
   */
  isScreenEnabled(screen: AppScreenKey): boolean {
    return this.configSignal().screens[screen];
  }

  private normalizeConfig(raw: unknown): AppConfig {
    if (!raw || typeof raw !== 'object') {
      return DEFAULT_APP_CONFIG;
    }

    const record = raw as Record<string, unknown>;
    const rawScreens =
      record['screens'] && typeof record['screens'] === 'object'
        ? (record['screens'] as Record<string, unknown>)
        : {};

    const screens: AppScreensConfig = {
      dashboard: this.toBoolean(rawScreens['dashboard'], DEFAULT_APP_CONFIG.screens.dashboard),
      applications: this.toBoolean(
        rawScreens['applications'],
        DEFAULT_APP_CONFIG.screens.applications,
      ),
      users: this.toBoolean(rawScreens['users'], DEFAULT_APP_CONFIG.screens.users),
      appAssignments: this.toBoolean(
        rawScreens['appAssignments'],
        DEFAULT_APP_CONFIG.screens.appAssignments,
      ),
      appConfiguration: this.toBoolean(
        rawScreens['appConfiguration'],
        DEFAULT_APP_CONFIG.screens.appConfiguration,
      ),
      github: this.toBoolean(rawScreens['github'], DEFAULT_APP_CONFIG.screens.github),
    };

    const appName =
      typeof record['appName'] === 'string' && record['appName'].trim()
        ? record['appName'].trim()
        : DEFAULT_APP_CONFIG.appName;

    return { appName, screens };
  }

  private toBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
  }
}
