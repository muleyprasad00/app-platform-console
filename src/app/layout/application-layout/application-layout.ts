import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap } from 'rxjs';

import { ApplicationConfiguration, NavigationItem } from '../../core/models/app-config.model';
import { AppConfigService } from '../../core/services/app-config.service';
import { AuthService } from '../../core/services/auth.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';
import { Footer } from '../footer/footer';

@Component({
  selector: 'app-application-layout',
  imports: [RouterOutlet, Sidebar, Header, Footer, AlertMessage],
  templateUrl: './application-layout.html',
  styleUrl: '../admin-layout/admin-layout.scss',
})
export class ApplicationLayout implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly appConfigService = inject(AppConfigService);
  protected readonly authService = inject(AuthService);

  protected readonly appId = signal('');
  protected readonly configuration = signal<ApplicationConfiguration | null>(null);
  protected readonly sidebarOpen = signal(false);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly appName = computed(
    () => this.configuration()?.application.name ?? this.appId(),
  );
  protected readonly showHome = computed(() => {
    const role = this.authService.currentUser()?.role;
    return !!role && !!this.appConfigService.defaultConfig()?.home?.iconRoles.includes(role);
  });
  protected readonly navigation = computed<NavigationItem[]>(
    () => this.configuration()?.navigation ?? [],
  );
  protected readonly layoutType = computed(
    () => this.configuration()?.layout.type ?? 'sidebar',
  );
  protected readonly   basePath = computed(() => `apps/${this.appId()}`);

  ngOnInit(): void {
    this.appConfigService.loadDefaultConfig().subscribe({ error: () => undefined });
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const appId = params.get('appId');
          this.loading.set(true);
          this.configuration.set(null);
          this.errorMessage.set('');
          if (!appId) {
            return of({
              appId: '',
              configuration: null,
              error: 'Application ID is missing from the route.',
            });
          }

          this.appId.set(appId);
          return this.appConfigService.loadConfig(appId).pipe(
            map((configuration) => ({ appId, configuration, error: '' })),
            catchError((err: unknown) =>
              of({
                appId,
                configuration: null,
                error: extractApiError(
                  err,
                  `Configuration for "${appId}" could not be loaded.`,
                ),
              }),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ appId, configuration, error }) => {
        if (appId) {
          this.appId.set(appId);
        }
        this.configuration.set(configuration);
        this.errorMessage.set(error);
        this.loading.set(false);
      });
  }

  protected toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  protected closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  protected toggleSidebarCollapsed(): void {
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected onLogout(): void {
    this.appConfigService.resetConfig();
    this.authService.logout();
  }
}
