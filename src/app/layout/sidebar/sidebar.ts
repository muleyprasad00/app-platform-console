import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';

interface NavItem {
  label: string;
  route: string;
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

  readonly isOpen = input(true);
  readonly closeSidebar = output<void>();

  private readonly allNavItems: NavItem[] = [
    { label: 'Dashboard', route: '/dashboard' },
    { label: 'Users', route: '/users', adminOnly: true },
    { label: 'Applications', route: '/applications' },
    { label: 'Configuration', route: '/configuration' },
    { label: 'GitHub', route: '/github' },
  ];

  protected readonly navItems = computed(() =>
    this.allNavItems.filter((item) => !item.adminOnly || this.authService.isAdmin()),
  );

  onNavigate(): void {
    this.closeSidebar.emit();
  }
}
