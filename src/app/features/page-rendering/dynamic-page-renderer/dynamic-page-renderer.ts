import { NgComponentOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnInit,
  Type,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { ApplicationConfiguration, NavigationItem } from '../../../core/models/app-config.model';
import { AppConfigService } from '../../../core/services/app-config.service';
import { AuthService } from '../../../core/services/auth.service';
import { extractApiError } from '../../../core/utils/api-error.util';
import { Applications } from '../../../pages/applications/applications';
import { Configuration } from '../../../pages/configuration/configuration';
import { Dashboard } from '../../../pages/dashboard/dashboard';
import { GitHub } from '../../../pages/github/github';
import { Users } from '../../../pages/users/users';
import { ConfiguredContentPage } from '../configured-content-page/configured-content-page';
import { ConfiguredDashboardPage } from '../configured-dashboard-page/configured-dashboard-page';
import { ConfiguredDetailPage } from '../configured-detail-page/configured-detail-page';

const PAGE_COMPONENTS: Record<string, Type<unknown>> = {
  applications: Applications,
  configuration: Configuration,
  'configured-dashboard': ConfiguredDashboardPage,
  content: ConfiguredContentPage,
  dashboard: Dashboard,
  detail: ConfiguredDetailPage,
  github: GitHub,
  users: Users,
};

@Component({
  selector: 'app-dynamic-page-renderer',
  imports: [NgComponentOutlet],
  templateUrl: './dynamic-page-renderer.html',
  styleUrl: './dynamic-page-renderer.scss',
})
export class DynamicPageRenderer implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly appConfigService = inject(AppConfigService);
  private readonly authService = inject(AuthService);
  private requestId = 0;

  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly selectedPage = signal<NavigationItem | null>(null);
  protected readonly pageComponent = signal<Type<unknown> | null>(null);
  protected readonly componentInputs = computed(() => {
    const page = this.selectedPage();
    const appIdFromRoute = this.route.snapshot.paramMap.get('appId')
      ?? this.appConfigService.defaultApplicationId();
    return page?.pageType === 'content' ||
      page?.pageType === 'grid' ||
      page?.pageType === 'configured-dashboard' ||
      page?.pageType === 'detail'
      ? { page, appId: appIdFromRoute }
      : {};
  });

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.loadCurrentPage());
    this.loadCurrentPage();
  }

  private loadCurrentPage(): void {
    const requestId = ++this.requestId;
    const appIdFromRoute = this.route.snapshot.pathFromRoot
      .map((route) => route.paramMap.get('appId'))
      .find((value): value is string => value !== null);

    this.loading.set(true);
    this.errorMessage.set('');
    this.selectedPage.set(null);
    this.pageComponent.set(null);

    const configuration$ = appIdFromRoute
      ? this.appConfigService.loadConfig(appIdFromRoute)
      : this.appConfigService.loadDefaultConfig();

    configuration$.subscribe({
      next: (configuration) => {
        if (requestId !== this.requestId) {
          return;
        }
        const appId =
          appIdFromRoute ?? this.appConfigService.defaultApplicationId();
        if (!appId) {
          this.errorMessage.set('The default application could not be resolved.');
          this.loading.set(false);
          return;
        }
        this.resolvePage(configuration, appId, appIdFromRoute !== undefined);
      },
      error: (err: unknown) => {
        if (requestId !== this.requestId) {
          return;
        }
        this.errorMessage.set(
          extractApiError(err, 'Application configuration could not be loaded.'),
        );
        this.loading.set(false);
      },
    });
  }

  private resolvePage(
    configuration: ApplicationConfiguration,
    appId: string,
    isApplicationRoute: boolean,
  ): void {
    const routePath = this.currentRoutePath(appId, isApplicationRoute);
    const allItems = this.appConfigService.flattenNavigation(configuration.navigation);

    if (!routePath) {
      const landingPage = allItems.find(
        (item) =>
          item.id === configuration.defaultLandingPage ||
          item.route === configuration.defaultLandingPage,
      );
      if (!landingPage) {
        this.errorMessage.set(`The configured landing page for "${appId}" is unavailable.`);
        this.loading.set(false);
        return;
      }
      const basePath = isApplicationRoute ? `apps/${appId}/` : '';
      void this.router.navigateByUrl(`/${basePath}${landingPage.route}`);
      return;
    }

    const navigationPath = this.appConfigService.findNavigationPath(
      configuration.navigation,
      routePath,
    );
    const page = navigationPath?.[navigationPath.length - 1];
    if (!page || !navigationPath) {
      this.errorMessage.set(`No page is configured for route "${routePath}".`);
      this.loading.set(false);
      return;
    }

    const userRole = this.authService.currentUser()?.role;
    if (!navigationPath.every((item) => this.appConfigService.isVisible(item, userRole))) {
      this.errorMessage.set('You do not have permission to view this page.');
      this.loading.set(false);
      return;
    }

    if (page.pageType === 'grid') {
      const requestId = this.requestId;
      void import('../configured-grid-page/configured-grid-page')
        .then(({ ConfiguredGridPage }) => {
          if (requestId !== this.requestId) {
            return;
          }
          this.activatePage(page, ConfiguredGridPage);
        })
        .catch(() => {
          if (requestId !== this.requestId) {
            return;
          }
          this.errorMessage.set('The configured grid page could not be loaded.');
          this.loading.set(false);
        });
      return;
    }

    const component = PAGE_COMPONENTS[page.pageType];
    if (!component) {
      this.errorMessage.set(`The page type "${page.pageType}" is not supported.`);
      this.loading.set(false);
      return;
    }

    this.activatePage(page, component);
  }

  private activatePage(page: NavigationItem, component: Type<unknown>): void {
    this.selectedPage.set(page);
    this.pageComponent.set(component);
    this.loading.set(false);
  }

  private currentRoutePath(appId: string, isApplicationRoute: boolean): string {
    let path = this.router.url.split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, '');
    if (isApplicationRoute) {
      const appPrefix = `apps/${appId}`;
      path = path.startsWith(appPrefix) ? path.slice(appPrefix.length) : path;
      path = path.replace(/^\/+/, '');
    }
    return this.normalizePath(path);
  }

  private normalizePath(path: string): string {
    return path.replace(/^\/+|\/+$/g, '');
  }
}
