import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { AppScreenKey } from '../../core/models/app-config.model';
import { AppConfigService } from '../../core/services/app-config.service';
import { AuthService } from '../../core/services/auth.service';

interface NavItem {
  label: string;
  route: string;
  screen?: AppScreenKey;
  adminOnly?: boolean;
}

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  private readonly authService = inject(AuthService);
  private readonly appConfigService = inject(AppConfigService);

  readonly isOpen = input(true);
  readonly closeSidebar = output<void>();

  protected readonly appName = computed(() => this.appConfigService.config().appName);

  private readonly allNavItems: NavItem[] = [
    { label: 'Dashboard', route: '/dashboard', screen: 'dashboard' },
    { label: 'Users', route: '/users', screen: 'users', adminOnly: true },
    { label: 'Applications', route: '/applications', screen: 'applications' },
    { label: 'Configuration', route: '/configuration', screen: 'appConfiguration' },
    { label: 'GitHub', route: '/github', screen: 'github' },
  ];

  protected readonly navItems = computed(() =>
    this.allNavItems.filter(
      (item) =>
        (!item.adminOnly || this.authService.isAdmin()) &&
        (!item.screen || this.appConfigService.isScreenEnabled(item.screen)),
    ),
  );

  onNavigate(): void {
    this.closeSidebar.emit();
  }
}
