import { Component, computed, forwardRef, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { NavigationItem } from '../../core/models/app-config.model';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-dynamic-navigation',
  imports: [RouterLink, RouterLinkActive, forwardRef(() => DynamicNavigation)],
  templateUrl: './dynamic-navigation.html',
  styleUrl: './dynamic-navigation.scss',
})
export class DynamicNavigation {
  private readonly authService = inject(AuthService);

  readonly items = input.required<NavigationItem[]>();
  readonly basePath = input('');
  readonly orientation = input<'sidebar' | 'topbar'>('sidebar');
  readonly collapsed = input(false);
  readonly closeNavigation = output<void>();

  protected readonly visibleItems = computed(() => {
    const role = this.authService.currentUser()?.role;
    return this.items().filter(
      (item) =>
        item.visible !== false && (!item.roles?.length || (!!role && item.roles.includes(role))),
    );
  });

  protected routeFor(item: NavigationItem): string {
    const prefix = this.basePath().replace(/^\/+|\/+$/g, '');
    const route = item.route.replace(/^\/+|\/+$/g, '');
    return `/${[prefix, route].filter(Boolean).join('/')}`;
  }

  protected iconFor(icon: string): string {
    const icons: Record<string, string> = {
      active: '✓',
      applications: '▦',
      configuration: '⚙',
      dashboard: '⌂',
      github: 'GH',
      projects: '▤',
      users: '♙',
    };
    return icons[icon] ?? icon;
  }

  protected onNavigate(): void {
    this.closeNavigation.emit();
  }
}
