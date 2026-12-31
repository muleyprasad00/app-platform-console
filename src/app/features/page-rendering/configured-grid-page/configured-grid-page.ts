import { Component, computed, effect, inject, input, signal } from '@angular/core';

import type {
  GridDataRow,
  GridPageConfiguration,
  NavigationItem,
  PageActionConfiguration,
} from '../../../core/models/app-config.model';
import { AuthService } from '../../../core/services/auth.service';
import { DynamicApiService } from '../../../core/services/dynamic-api.service';
import { extractApiError } from '../../../core/utils/api-error.util';
import { DataGrid } from '../../data-grid/data-grid';
import { getMockGridData } from '../../data-grid/mock-grid-data';
import { GridConfigStudio } from '../../grid-config-studio/grid-config-studio';
import { DynamicFormDialog } from '../dynamic-form-dialog/dynamic-form-dialog';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-configured-grid-page',
  imports: [DataGrid, GridConfigStudio, DynamicFormDialog, ConfirmDialog],
  templateUrl: './configured-grid-page.html',
  styleUrl: './configured-grid-page.scss',
})
export class ConfiguredGridPage {
  private readonly dynamicApi = inject(DynamicApiService);
  protected readonly authService = inject(AuthService);

  readonly page = input.required<NavigationItem>();
  readonly appId = input<string>('');

  protected readonly studioOpen = signal(false);
  protected readonly activeAction = signal<PageActionConfiguration | null>(null);
  protected readonly pendingDelete = signal<{
    action: PageActionConfiguration;
    row: GridDataRow;
  } | null>(null);
  protected readonly selectedRow = signal<GridDataRow | null>(null);
  protected readonly detailRow = signal<GridDataRow | null>(null);
  protected readonly detailData = signal<unknown>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal('');
  protected readonly actionSaving = signal(false);
  protected readonly actionError = signal('');
  private readonly activeGrid = signal<GridPageConfiguration | null>(null);
  private readonly apiRows = signal<GridDataRow[] | null>(null);
  private readonly apiError = signal('');
  private readonly refreshTick = signal(0);
  protected readonly totalRows = signal(0);
  protected readonly grid = computed(() => this.activeGrid() ?? this.page().grid ?? null);
  protected readonly visibleToolbarActions = computed(() => {
    const role = this.authService.currentUser()?.role;
    return (this.grid()?.actions ?? []).filter(
      (action) =>
        action.scope !== 'row' &&
        (!action.roles?.length || (!!role && action.roles.includes(role))),
    );
  });
  protected readonly visibleRowActions = computed(() => {
    const role = this.authService.currentUser()?.role;
    return (this.grid()?.actions ?? []).filter(
      (action) =>
        action.scope === 'row' &&
        (!action.roles?.length || (!!role && action.roles.includes(role))),
    );
  });
  protected readonly resolvedColumnDefs = computed(() => {
    const baseCols = this.grid()?.columnDefs ?? [];
    const rowActions = this.visibleRowActions();
    if (rowActions.length === 0) {
      return baseCols;
    }

    return [
      ...baseCols,
      {
        headerName: 'Actions',
        colId: '__actions__',
        width: Math.max(88, rowActions.length * 44),
        sortable: false,
        filter: false,
        resizable: false,
        pinned: 'right' as const,
        cellRenderer: (params: { data?: GridDataRow }) => {
          const container = document.createElement('div');
          container.className = 'grid-inline-actions';
          for (const action of rowActions) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
              action.method === 'DELETE'
                ? 'grid-inline-action grid-inline-action--danger'
                : 'grid-inline-action';
            if (action.method === 'PATCH') {
              btn.classList.add('grid-inline-action--status');
            }
            btn.title = action.label;
            btn.setAttribute('aria-label', action.label);
            btn.appendChild(this.createActionIcon(action.method));
            btn.addEventListener('click', (event) => {
              event.stopPropagation();
              if (params.data) {
                this.openRowAction(action, params.data);
              }
            });
            container.appendChild(btn);
          }
          return container;
        },
      },
    ];
  });

  private createActionIcon(method: PageActionConfiguration['method']): SVGSVGElement {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (method === 'VIEW') {
      const eye = document.createElementNS(namespace, 'path');
      eye.setAttribute('d', 'M2 12s3.6-6.5 10-6.5 10 6.5 10 6.5-3.6 6.5-10 6.5S2 12 2 12Z');
      const pupil = document.createElementNS(namespace, 'circle');
      pupil.setAttribute('cx', '12');
      pupil.setAttribute('cy', '12');
      pupil.setAttribute('r', '2.7');
      svg.append(eye, pupil);
    } else if (method === 'DELETE') {
      const bin = document.createElementNS(namespace, 'path');
      bin.setAttribute('d', 'M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6');
      svg.appendChild(bin);
    } else if (method === 'PATCH') {
      const power = document.createElementNS(namespace, 'path');
      power.setAttribute('d', 'M12 2v10m-5.7-5.6a8 8 0 1 0 11.4 0');
      svg.appendChild(power);
    } else {
      const pencil = document.createElementNS(namespace, 'path');
      pencil.setAttribute('d', 'm15 5 4 4M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z');
      svg.appendChild(pencil);
    }
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    return svg;
  }
  protected readonly actionInitialValue = computed<Record<string, unknown>>(() => {
    const action = this.activeAction();
    return action?.scope === 'row' && this.selectedRow()
      ? { ...(this.selectedRow() as Record<string, unknown>) }
      : {};
  });

  protected readonly rowData = computed(() => {
    const grid = this.grid();
    if (!grid) {
      return null;
    }
    return grid.api ? this.apiRows() : getMockGridData(grid.dataSource);
  });

  protected readonly dataSourceError = computed(() => {
    const grid = this.grid();
    if (!grid) {
      return '';
    }
    if (grid.api) {
      return this.apiError();
    }
    return this.rowData() === null
      ? `No mock data source is registered for "${grid.dataSource}".`
      : '';
  });

  constructor() {
    effect(() => {
      this.refreshTick();
      const grid = this.grid();
      if (!grid?.api) {
        this.apiRows.set(null);
        this.apiError.set('');
        this.totalRows.set(0);
        return;
      }

      const queryParams =
        grid.api.mode === 'server' && grid.api.pagination?.enabled
          ? { page: 1, page_size: grid.api.pagination.pageSize }
          : undefined;

      this.apiError.set('');
      this.dynamicApi.fetchGridData<GridDataRow>(grid.api, queryParams).subscribe({
        next: ({ items, total }) => {
          this.apiRows.set(items);
          this.totalRows.set(total);
        },
        error: (err: unknown) => {
          this.apiRows.set(null);
          this.totalRows.set(0);
          this.apiError.set(
            extractApiError(err, `Failed to load data from "${grid.api?.endpoint}".`),
          );
        },
      });
    });
  }

  protected onRowSelected(row: GridDataRow | null): void {
    this.selectedRow.set(row);
  }

  protected openRowAction(action: PageActionConfiguration, row: GridDataRow): void {
    this.selectedRow.set(row);
    if (action.method === 'VIEW') {
      this.detailRow.set(row);
      this.detailData.set(row);
      this.detailError.set('');
      if (action.endpoint.includes('{id}') && row['id'] === undefined) {
        this.detailError.set('This record does not contain an id for the detail request.');
        return;
      }
      const endpoint = action.endpoint.replace('{id}', String(row['id'] ?? ''));
      this.detailLoading.set(true);
      this.dynamicApi.sendRequest<unknown>('GET', endpoint).subscribe({
        next: (response) => {
          this.detailData.set(response);
          this.detailLoading.set(false);
        },
        error: (err: unknown) => {
          this.detailError.set(extractApiError(err, `Failed to load details from "${endpoint}".`));
          this.detailLoading.set(false);
        },
      });
      return;
    }
    if (action.method === 'DELETE') {
      this.pendingDelete.set({ action, row });
      return;
    }
    this.actionError.set('');
    this.activeAction.set(action);
  }

  protected cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  protected confirmDelete(): void {
    const pending = this.pendingDelete();
    if (!pending) {
      return;
    }
    const { action, row } = pending;
    const endpoint =
      row['id'] !== undefined
        ? action.endpoint.replace('{id}', String(row['id']))
        : action.endpoint;

    this.actionSaving.set(true);
    this.apiError.set('');
    this.dynamicApi.sendRequest('DELETE', endpoint).subscribe({
      next: () => {
        this.actionSaving.set(false);
        this.pendingDelete.set(null);
        this.selectedRow.set(null);
        this.refreshTick.update((tick) => tick + 1);
      },
      error: (err: unknown) => {
        this.actionSaving.set(false);
        this.pendingDelete.set(null);
        this.apiError.set(extractApiError(err, `Failed to execute "${action.label}".`));
      },
    });
  }

  protected openAction(action: PageActionConfiguration): void {
    if (action.scope === 'row' && !this.selectedRow()) {
      return;
    }
    this.actionError.set('');
    this.activeAction.set(action);
  }

  protected closeAction(): void {
    this.activeAction.set(null);
    this.actionError.set('');
  }

  protected submitAction(payload: Record<string, unknown>): void {
    const action = this.activeAction();
    if (!action || action.method === 'VIEW') {
      return;
    }
    const row = this.selectedRow();
    const endpoint =
      action.scope === 'row' && row?.['id'] !== undefined
        ? action.endpoint.replace('{id}', String(row['id']))
        : action.endpoint;

    this.actionSaving.set(true);
    this.actionError.set('');
    this.dynamicApi.sendRequest(action.method, endpoint, payload).subscribe({
      next: () => {
        this.actionSaving.set(false);
        this.activeAction.set(null);
        this.selectedRow.set(null);
        this.refreshTick.update((tick) => tick + 1);
      },
      error: (err: unknown) => {
        this.actionSaving.set(false);
        this.actionError.set(extractApiError(err, `Failed to execute "${action.label}".`));
      },
    });
  }

  protected closeDetails(): void {
    this.detailRow.set(null);
    this.detailData.set(null);
    this.detailLoading.set(false);
    this.detailError.set('');
  }

  protected detailEntries(): Array<{ key: string; value: string }> {
    const data = this.detailData();
    if (Array.isArray(data)) {
      return data.flatMap((record, index) => {
        if (!record || typeof record !== 'object' || Array.isArray(record)) {
          return [{ key: `Record ${index + 1}`, value: String(record) }];
        }
        return Object.entries(record as Record<string, unknown>).map(([key, value]) => ({
          key: `${index + 1}. ${key.replaceAll('_', ' ')}`,
          value: value === null || value === undefined || value === '' ? '—' : String(value),
        }));
      });
    }
    if (!data || typeof data !== 'object') {
      return [];
    }
    return Object.entries(data as Record<string, unknown>).map(([key, value]) => ({
      key: key.replaceAll('_', ' '),
      value: value === null || value === undefined || value === '' ? '—' : String(value),
    }));
  }

  protected openStudio(): void {
    if (this.page().pageType === 'grid') this.studioOpen.set(true);
  }

  protected closeStudio(): void {
    this.studioOpen.set(false);
  }

  protected applyGrid(grid: GridPageConfiguration): void {
    this.activeGrid.set(grid);
  }
}
