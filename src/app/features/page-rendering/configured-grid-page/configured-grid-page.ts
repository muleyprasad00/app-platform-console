import { Component, computed, input, signal } from '@angular/core';

import type { GridPageConfiguration, NavigationItem } from '../../../core/models/app-config.model';
import { DataGrid } from '../../data-grid/data-grid';
import { getMockGridData } from '../../data-grid/mock-grid-data';
import { GridConfigStudio } from '../../grid-config-studio/grid-config-studio';

@Component({
  selector: 'app-configured-grid-page',
  imports: [DataGrid, GridConfigStudio],
  templateUrl: './configured-grid-page.html',
  styleUrl: './configured-grid-page.scss',
})
export class ConfiguredGridPage {
  readonly page = input.required<NavigationItem>();
  readonly appId = input<string>('');

  protected readonly studioOpen = signal(false);
  private readonly activeGrid = signal<GridPageConfiguration | null>(null);
  protected readonly grid = computed(() => this.activeGrid() ?? this.page().grid ?? null);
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
