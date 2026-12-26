export interface ConfiguredApplicationMetadata {
  name?: string;
  icon?: string;
  description?: string;
  showInLauncher?: boolean;
}

export interface ConfiguredLayout {
  type: 'sidebar' | 'topbar';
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
}

export interface ApplicationConfiguration {
  application: ConfiguredApplicationMetadata;
  layout: ConfiguredLayout;
  defaultLandingPage: string;
  navigation: NavigationItem[];
}
