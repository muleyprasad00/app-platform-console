import { Component, effect, inject, input, signal } from '@angular/core';

import type {
  DashboardWidgetConfiguration,
  NavigationItem,
} from '../../../core/models/app-config.model';
import { DynamicApiService } from '../../../core/services/dynamic-api.service';
import { extractApiError } from '../../../core/utils/api-error.util';

@Component({
  selector: 'app-configured-dashboard-page',
  templateUrl: './configured-dashboard-page.html',
  styleUrl: './configured-dashboard-page.scss',
})
export class ConfiguredDashboardPage {
  private readonly dynamicApi = inject(DynamicApiService);

  readonly page = input.required<NavigationItem>();
  readonly appId = input<string>('');

  protected readonly data = signal<Record<string, unknown> | null>(null);
  protected readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      const endpoint = this.page().dashboard?.endpoint;
      if (!endpoint) {
        this.data.set(null);
        this.errorMessage.set('Dashboard endpoint is not configured.');
        return;
      }

      this.errorMessage.set('');
      this.dynamicApi.sendRequest<Record<string, unknown>>('GET' as 'POST', endpoint).subscribe({
        next: (response) => this.data.set(response),
        error: (err: unknown) => {
          this.data.set(null);
          this.errorMessage.set(
            extractApiError(err, `Failed to load dashboard data from "${endpoint}".`),
          );
        },
      });
    });
  }

  protected formatValue(widget: DashboardWidgetConfiguration): string {
    const raw = this.data()?.[widget.valueField];
    if (raw === null || raw === undefined) {
      return '—';
    }
    if (widget.format === 'currency') {
      const num = Number(raw);
      return Number.isFinite(num)
        ? num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : String(raw);
    }
    return String(raw);
  }
}
