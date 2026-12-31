import { Component, computed, input, output, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import {
  ClientSideRowModelModule,
  CheckboxEditorModule,
  CsvExportModule,
  DateFilterModule,
  DateEditorModule,
  ModuleRegistry,
  NumberEditorModule,
  NumberFilterModule,
  PaginationModule,
  RowSelectionModule,
  TextEditorModule,
  TextFilterModule,
  themeQuartz,
} from 'ag-grid-community';
import type { GridApi, GridOptions, GridReadyEvent } from 'ag-grid-community';
import {
  ColumnsToolPanelModule,
  FiltersToolPanelModule,
  RowGroupingModule,
  RowGroupingPanelModule,
  SetFilterModule,
  SideBarModule,
  LicenseManager,
} from 'ag-grid-enterprise';

import type { GridDataRow } from '../../core/models/app-config.model';
import { environment } from '../../../environments/environment';

ModuleRegistry.registerModules([
  ClientSideRowModelModule,
  CheckboxEditorModule,
  CsvExportModule,
  DateEditorModule,
  DateFilterModule,
  ColumnsToolPanelModule,
  FiltersToolPanelModule,
  NumberEditorModule,
  NumberFilterModule,
  PaginationModule,
  RowSelectionModule,
  RowGroupingModule,
  RowGroupingPanelModule,
  SetFilterModule,
  SideBarModule,
  TextEditorModule,
  TextFilterModule,
]);

if (environment.agGridLicenseKey) {
  LicenseManager.setLicenseKey(environment.agGridLicenseKey);
}

@Component({
  selector: 'app-data-grid',
  imports: [AgGridAngular],
  templateUrl: './data-grid.html',
  styleUrl: './data-grid.scss',
})
export class DataGrid {
  readonly columnDefs = input.required<GridOptions<GridDataRow>['columnDefs']>();
  readonly rowData = input.required<GridDataRow[]>();
  readonly gridOptions = input<GridOptions<GridDataRow>>({});
  readonly rowSelected = output<GridDataRow | null>();

  protected readonly theme = themeQuartz;
  protected readonly api = signal<GridApi<GridDataRow> | null>(null);
  protected readonly resolvedGridOptions = computed<GridOptions<GridDataRow>>(() => ({
    defaultColDef: {
      sortable: true,
      filter: true,
      resizable: true,
      ...this.gridOptions().defaultColDef,
    },
    ...this.gridOptions(),
    onRowClicked: (event) => {
      this.rowSelected.emit(event.data ?? null);
    },
  }));

  protected onGridReady(event: GridReadyEvent<GridDataRow>): void {
    this.api.set(event.api);
  }

  protected exportCsv(): void {
    this.api()?.exportDataAsCsv();
  }
}
