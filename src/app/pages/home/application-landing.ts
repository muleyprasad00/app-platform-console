import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';

import { ConfiguredApplicationMetadata } from '../../core/models/app-config.model';
import { ApplicationItem } from '../../core/models/platform.model';
import { AppConfigService } from '../../core/services/app-config.service';
import { ApplicationService } from '../../core/services/application.service';
import { AuthService } from '../../core/services/auth.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';
import { Dashboard } from '../dashboard/dashboard';

@Component({
  selector: 'app-application-landing',
  imports: [RouterLink, AlertMessage, Dashboard],
  templateUrl: './application-landing.html',
  styleUrl: './application-landing.scss',
})
export class ApplicationLanding implements OnInit {
  private readonly applicationService = inject(ApplicationService);
  private readonly appConfigService = inject(AppConfigService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly authService = inject(AuthService);
  private shouldRedirectToDefault = true;
  private readonly launcherRequested = signal(false);
  protected readonly showApplicationLauncher = computed(() => {
    const role = this.authService.currentUser()?.role;
    return this.launcherRequested() && !!role &&
      !!this.appConfigService.defaultConfig()?.home?.iconRoles.includes(role);
  });
  protected readonly defaultHomeView = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role
      ? this.appConfigService.defaultConfig()?.home?.defaultViewByRole[role]
      : undefined;
  });

  protected readonly applications = signal<ApplicationItem[]>([]);
  protected readonly applicationMetadata = signal<
    Record<string, ConfiguredApplicationMetadata>
  >({});
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly visibleApplications = computed(() =>
    this.applications()
      .filter((application) =>
        this.applicationMetadata()[application.app_id]?.showInLauncher !== false,
      )
      .sort(
        (left, right) =>
          Number(this.applicationIsDefault(right)) -
          Number(this.applicationIsDefault(left)),
      ),
  );

  ngOnInit(): void {
    let configReady = false;
    this.route.queryParamMap.subscribe((params) => {
      this.launcherRequested.set(params.get('switchApps') === 'true');
      if (configReady && this.showApplicationLauncher()) {
        this.shouldRedirectToDefault = false;
        this.loadApplications();
      }
    });
    this.appConfigService.loadDefaultConfig().subscribe({
      next: (config) => {
        configReady = true;
        if (!config.home) {
          this.errorMessage.set('Home settings are missing from the default application configuration.');
          this.loading.set(false);
          return;
        }
        const role = this.authService.currentUser()?.role;
        const defaultView = role
          ? config.home?.defaultViewByRole[role]
          : undefined;
        const showLauncher = this.showApplicationLauncher();
        this.shouldRedirectToDefault = !showLauncher && defaultView === 'applications';
        if (showLauncher || defaultView === 'applications') {
          this.loadApplications();
        }
      },
      error: (err: unknown) => {
        this.errorMessage.set(extractApiError(err, 'Platform configuration could not be loaded.'));
        this.loading.set(false);
      },
    });
  }

  protected applicationName(application: ApplicationItem): string {
    return this.applicationMetadata()[application.app_id]?.name ?? application.name;
  }

  protected applicationIsDefault(application: ApplicationItem): boolean {
    const userDefaultId = this.authService.currentUser()?.default_application_id;
    if (
      userDefaultId != null &&
      this.applications().some((available) => available.id === userDefaultId)
    ) {
      return application.id === userDefaultId;
    }
    return application.is_default;
  }

  protected loadApplications(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.applicationMetadata.set({});

    this.applicationService.getApplications().subscribe({
      next: (applications) => {
        this.applications.set(applications);
        this.loadApplicationMetadata(applications);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          extractApiError(err, 'Could not load your assigned applications.'),
        );
      },
    });
  }

  private loadApplicationMetadata(applications: ApplicationItem[]): void {
    if (applications.length === 0) {
      this.loading.set(false);
      return;
    }

    forkJoin(
      applications.map((application) =>
        this.appConfigService.loadConfig(application.app_id).pipe(
          map((config) => ({
            appId: application.app_id,
            metadata: config.application,
            error: null as string | null,
          })),
          catchError((err: unknown) =>
            of({
              appId: application.app_id,
              metadata: null,
              error: extractApiError(
                err,
                `Configuration for "${application.app_id}" could not be loaded.`,
              ),
            }),
          ),
        ),
      ),
    ).subscribe((results) => {
      const metadata: Record<string, ConfiguredApplicationMetadata> = {};
      for (const result of results) {
        if (result.metadata) {
          metadata[result.appId] = result.metadata;
        }
      }
      this.applicationMetadata.set(metadata);

      const failures = results
        .filter((result) => result.error)
        .map((result) => result.error);
      if (failures.length) {
        this.errorMessage.set(failures.join(' '));
      }
      this.loading.set(false);

      if (this.shouldRedirectToDefault) {
        this.shouldRedirectToDefault = false;
        const defaultApplicationId = this.authService.currentUser()?.default_application_id;
        const defaultApplication = applications.find(
          (application) =>
            application.id === defaultApplicationId &&
            metadata[application.app_id]?.showInLauncher !== false,
        );
        if (defaultApplication) {
          void this.router.navigate(['/apps', defaultApplication.app_id]);
        }
      }
    });
  }
}
