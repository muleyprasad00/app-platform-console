import type { ColDef, GridOptions } from 'ag-grid-community';

export interface ConfiguredApplicationMetadata {
  name?: string;
  icon?: string;
  description?: string;
  showInLauncher?: boolean;
}

export interface ConfiguredLayout {
  type: 'sidebar' | 'topbar';
}

export interface ConfiguredHome {
  sidebarRoles: string[];
  iconRoles: string[];
  defaultViewByRole: Record<string, 'dashboard' | 'applications'>;
}

export interface NavigationItem {
  id: string;
  label: string;
  route: string;
  pageType: string;
  icon?: string;
  visible?: boolean;
  roles?: string[];
  title?: string;
  description?: string;
  children?: NavigationItem[];
  grid?: GridPageConfiguration;
  dashboard?: DashboardPageConfiguration;
  detail?: DetailPageConfiguration;
}

export type GridDataRow = Record<string, string | number | boolean>;

export type GridDataSourceMode = 'client' | 'server';

export type GridDataSourceMethod = 'GET';

export interface GridPaginationConfiguration {
  enabled: boolean;
  pageSize: number;
  pageSizeOptions: number[];
}

export interface GridResponseMappingConfiguration {
  itemsPath?: string;
  totalPath?: string;
}

export interface GridApiDataSourceConfiguration {
  endpoint: string;
  method: GridDataSourceMethod;
  mode: GridDataSourceMode;
  pagination?: GridPaginationConfiguration;
  responseMapping?: GridResponseMappingConfiguration;
}

export interface GridPageConfiguration {
  dataSource: string;
  api?: GridApiDataSourceConfiguration;
  actions?: PageActionConfiguration[];
  columnDefs: ColDef<GridDataRow>[];
  options?: Omit<GridOptions<GridDataRow>, 'columnDefs' | 'rowData' | 'onGridReady'>;
}

export type FormFieldType = 'text' | 'textarea' | 'number' | 'currency' | 'date' | 'select';

export interface FormFieldOption {
  label: string;
  value: string | number | boolean;
}

export interface FormFieldOptionsSource {
  endpoint: string;
  labelField: string;
  valueField: string;
  filterBy?: {
    field: string;
    queryParam: string;
  };
  create?: {
    endpoint: string;
    label: string;
    fields: FormFieldConfiguration[];
    setFields?: Record<string, string>;
  };
}

export interface FormFieldConfiguration {
  name: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
  options?: FormFieldOption[];
  optionsSource?: FormFieldOptionsSource;
  defaultValue?: string | number | boolean | null;
}

export interface PageActionConfiguration {
  id: string;
  label: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'VIEW';
  endpoint: string;
  scope?: 'toolbar' | 'row';
  roles?: string[];
  confirmMessage?: string;
  fields?: FormFieldConfiguration[];
}

export interface DashboardWidgetConfiguration {
  title: string;
  valueField: string;
  format?: 'number' | 'currency' | 'text';
}

export interface DashboardPageConfiguration {
  endpoint: string;
  widgets: DashboardWidgetConfiguration[];
  chart?: DashboardChartConfiguration;
}

export interface DashboardChartConfiguration {
  title: string;
  description?: string;
  dataField: string;
  labelField: string;
  valueField: string;
  format?: 'number' | 'currency';
}

export interface DetailFieldConfiguration {
  label: string;
  field: string;
  format?: 'number' | 'currency' | 'date' | 'text';
}

export interface DetailPageConfiguration {
  endpoint: string;
  fields: DetailFieldConfiguration[];
}

export interface ApplicationConfiguration {
  application: ConfiguredApplicationMetadata;
  home?: ConfiguredHome;
  layout: ConfiguredLayout;
  defaultLandingPage: string;
  navigation: NavigationItem[];
  numbering?: RecordNumberingConfiguration;
}

export interface RecordNumberingConfiguration {
  projectCodePrefix?: string;
  salesReceiptPrefix?: string;
  purchasePrefix?: string;
  paymentPrefix?: string;
}
