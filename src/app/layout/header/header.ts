import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-header',
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  readonly title = input('App Platform Console');
  readonly userName = input<string | null>(null);
  readonly toggleSidebar = output<void>();
  readonly logoutClick = output<void>();

  onToggle(): void {
    this.toggleSidebar.emit();
  }

  onLogout(): void {
    this.logoutClick.emit();
  }
}
