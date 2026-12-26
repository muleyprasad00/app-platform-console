import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { NavigationItem } from '../../core/models/app-config.model';
import { DynamicNavigation } from '../navigation/dynamic-navigation';

@Component({
  selector: 'app-sidebar',
  imports: [DynamicNavigation, RouterLink],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  readonly appName = input('Platform');
  readonly navigation = input.required<NavigationItem[]>();
  readonly basePath = input('');
  readonly layoutType = input<'sidebar' | 'topbar'>('sidebar');
  readonly isOpen = input(true);
  readonly closeSidebar = output<void>();

  onNavigate(): void {
    this.closeSidebar.emit();
  }
}
