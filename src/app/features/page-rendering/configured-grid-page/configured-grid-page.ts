import { Component, computed, input } from '@angular/core';

import type { NavigationItem } from '../../../core/models/app-config.model';
import { DataGrid } from '../../data-grid/data-grid';
import { getMockGridData } from '../../data-grid/mock-grid-data';

@Component({
  selector: 'app-configured-grid-page',
  imports: [DataGrid],
  templateUrl: './configured-grid-page.html',
  styleUrl: './configured-grid-page.scss',
})
export class ConfiguredGridPage {
  readonly page = input.required<NavigationItem>();

  protected readonly grid = computed(() => this.page().grid ?? null);
  protected readonly rowData = computed(() => {
    const grid = this.grid();
    return grid ? getMockGridData(grid.dataSource) : null;
  });
  protected readonly dataSourceError = computed(() => {
    const grid = this.grid();
    return grid && this.rowData() === null
      ? `No mock data source is registered for "${grid.dataSource}".`
      : '';
  });
}
