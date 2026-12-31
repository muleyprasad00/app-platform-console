import { Component, effect, inject, input, signal } from '@angular/core';

import type {
  DetailFieldConfiguration,
  NavigationItem,
} from '../../../core/models/app-config.model';
import { DynamicApiService } from '../../../core/services/dynamic-api.service';
import { extractApiError } from '../../../core/utils/api-error.util';

@Component({
  selector: 'app-configured-detail-page',
  templateUrl: './configured-detail-page.html',
  styleUrl: './configured-detail-page.scss',
})
export class ConfiguredDetailPage {
  private readonly dynamicApi = inject(DynamicApiService);

  readonly page = input.required<NavigationItem>();
  readonly appId = input<string>('');

  protected readonly record = signal<Record<string, unknown> | null>(null);
  protected readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      const endpoint = this.page().detail?.endpoint;
      if (!endpoint) {
        this.record.set(null);
        this.errorMessage.set('Detail endpoint is not configured.');
        return;
      }

      this.errorMessage.set('');
      this.dynamicApi.sendRequest<Record<string, unknown>>('GET' as 'POST', endpoint).subscribe({
        next: (response) => this.record.set(response),
        error: (err: unknown) => {
          this.record.set(null);
          this.errorMessage.set(
            extractApiError(err, `Failed to load details from "${endpoint}".`),
          );
        },
      });
    });
  }

  protected formatValue(field: DetailFieldConfiguration): string {
    const raw = this.record()?.[field.field];
    if (raw === null || raw === undefined || raw === '') {
      return '—';
    }
    if (field.format === 'currency') {
      const num = Number(raw);
      return Number.isFinite(num)
        ? num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : String(raw);
    }
    return String(raw);
  }
}
