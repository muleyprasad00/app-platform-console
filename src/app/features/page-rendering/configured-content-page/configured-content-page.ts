import { Component, input } from '@angular/core';

import { NavigationItem } from '../../../core/models/app-config.model';

@Component({
  selector: 'app-configured-content-page',
  templateUrl: './configured-content-page.html',
  styleUrl: './configured-content-page.scss',
})
export class ConfiguredContentPage {
  readonly page = input.required<NavigationItem>();
}
