import { Component, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-header',
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  private readonly router = inject(Router);
  readonly title = input('App Platform Console');
  readonly userName = input<string | null>(null);
  readonly showMenu = input(true);
  readonly showHome = input(true);
  readonly toggleSidebar = output<void>();
  readonly logoutClick = output<void>();

  onHome(): void {
    void this.router.navigate(['/home'], { queryParams: { switchApps: 'true' } });
  }

  onToggle(): void {
    this.toggleSidebar.emit();
  }

  onLogout(): void {
    this.logoutClick.emit();
  }
}
