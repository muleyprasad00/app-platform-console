import { Component, computed, effect, inject, input, signal } from '@angular/core';

import type {
  DashboardWidgetConfiguration,
  DashboardChartConfiguration,
  NavigationItem,
} from '../../../core/models/app-config.model';
import { DynamicApiService } from '../../../core/services/dynamic-api.service';
import { extractApiError } from '../../../core/utils/api-error.util';

interface DashboardChartRow {
  label: string;
  value: number;
  width: number;
  displayValue: string;
}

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
  protected readonly chartRows = computed(() => {
    const chart = this.page().dashboard?.chart;
    const rows = this.data()?.[chart?.dataField ?? ''];
    if (!chart || !Array.isArray(rows)) {
      return [];
    }

    const values = rows.flatMap((item): Array<{ label: string; value: number }> => {
      if (!item || typeof item !== 'object') {
        return [];
      }
      const record = item as Record<string, unknown>;
      const label = record[chart.labelField];
      const value = Number(record[chart.valueField]);
      return typeof label === 'string' && Number.isFinite(value) && value >= 0
        ? [{ label, value }]
        : [];
    });
    const maxValue = Math.max(...values.map((item) => item.value), 0);

    return values.map((item) => ({
      ...item,
      width: maxValue > 0 ? Math.max((item.value / maxValue) * 100, 1) : 0,
      displayValue: this.formatChartValue(item.value, chart),
    }));
  });

  constructor() {
    effect(() => {
      const endpoint = this.page().dashboard?.endpoint;
      if (!endpoint) {
        this.data.set(null);
        this.errorMessage.set('Dashboard endpoint is not configured.');
        return;
      }

      this.errorMessage.set('');
      this.dynamicApi.sendRequest<Record<string, unknown>>('GET', endpoint).subscribe({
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

  private formatChartValue(value: number, chart: DashboardChartConfiguration): string {
    if (chart.format === 'currency') {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(value);
    }
    return value.toLocaleString();
  }
}
