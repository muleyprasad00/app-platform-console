import { Component, inject } from '@angular/core';

import { LoaderService } from '../../core/services/loader.service';

@Component({
  selector: 'app-global-loader',
  standalone: true,
  templateUrl: './global-loader.html',
  styleUrl: './global-loader.scss',
})
export class GlobalLoaderComponent {
  private readonly loaderService = inject(LoaderService);

  protected readonly loading = this.loaderService.loading;
  protected readonly loadingMessage = this.loaderService.loadingMessage;
}
