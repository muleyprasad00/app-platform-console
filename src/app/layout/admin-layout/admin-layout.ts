import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { NavigationItem } from '../../core/models/app-config.model';
import {
  AppConfigService,
} from '../../core/services/app-config.service';
import { AuthService } from '../../core/services/auth.service';
import { AlertMessage } from '../../shared/alert-message/alert-message';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, Sidebar, Header, AlertMessage],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayout implements OnInit {
  protected readonly authService = inject(AuthService);
  protected readonly appConfigService = inject(AppConfigService);
  protected readonly sidebarOpen = signal(false);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly config = this.appConfigService.defaultConfig;
  protected readonly appName = computed(
    () => this.config()?.application.name ?? 'Platform',
  );
  protected readonly navigation = computed<NavigationItem[]>(
    () => this.config()?.navigation ?? [],
  );
  protected readonly layoutType = computed(
    () => this.config()?.layout.type ?? 'sidebar',
  );

  ngOnInit(): void {
    this.appConfigService.loadDefaultConfig().subscribe({
      error: () => this.errorMessage.set('Platform configuration could not be loaded.'),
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
