import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { NavigationItem } from '../../core/models/app-config.model';
import {
  AppConfigService,
} from '../../core/services/app-config.service';
import { AuthService } from '../../core/services/auth.service';
import { AlertMessage } from '../../shared/alert-message/alert-message';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';
import { Footer } from '../footer/footer';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, Sidebar, Header, Footer, AlertMessage],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayout implements OnInit {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);
  protected readonly appConfigService = inject(AppConfigService);
  protected readonly sidebarOpen = signal(false);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly isHomeRoute = signal(this.isHomeUrl(this.router.url));
  protected readonly config = this.appConfigService.defaultConfig;
  protected readonly showSidebar = computed(() => {
    if (!this.isHomeRoute()) {
      return true;
    }
    const role = this.authService.currentUser()?.role;
    return !!role && !!this.config()?.home?.sidebarRoles.includes(role);
  });
  protected readonly appName = computed(
    () => this.config()?.application.name ?? '',
  );
  protected readonly showHome = computed(() => {
    const role = this.authService.currentUser()?.role;
    return !!role && !!this.config()?.home?.iconRoles.includes(role);
  });
  protected readonly navigation = computed<NavigationItem[]>(
    () => {
      const role = this.authService.currentUser()?.role;
      return role ? this.navigationForRole(this.config()?.navigation ?? [], role) : [];
    },
  );
  protected readonly layoutType = computed(
    () => this.config()?.layout.type ?? 'sidebar',
  );

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => this.isHomeRoute.set(this.isHomeUrl(event.urlAfterRedirects)));

    this.appConfigService.loadDefaultConfig().subscribe({
      error: () => this.errorMessage.set('Platform configuration could not be loaded.'),
    });
  }

  private isHomeUrl(url: string): boolean {
    return url.split('?')[0].replace(/\/$/, '') === '/home';
  }

  private navigationForRole(items: NavigationItem[], role: string): NavigationItem[] {
    return items.flatMap((item) => {
      if (item.visible === false || !item.roles?.includes(role)) {
        return [];
      }
      return [{
        ...item,
        children: this.navigationForRole(item.children ?? [], role),
      }];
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
