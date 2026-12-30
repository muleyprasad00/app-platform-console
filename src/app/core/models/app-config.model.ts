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
}

export type GridDataRow = Record<string, string | number | boolean>;

export interface GridPageConfiguration {
  dataSource: string;
  columnDefs: ColDef<GridDataRow>[];
  options?: Omit<GridOptions<GridDataRow>, 'columnDefs' | 'rowData' | 'onGridReady'>;
}

export interface ApplicationConfiguration {
  application: ConfiguredApplicationMetadata;
  home?: ConfiguredHome;
  layout: ConfiguredLayout;
  defaultLandingPage: string;
  navigation: NavigationItem[];
}
