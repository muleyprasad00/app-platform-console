/**
 * Feature flags controlling screen visibility and route access.
 */
export interface AppScreensConfig {
  dashboard: boolean;
  applications: boolean;
  users: boolean;
  appAssignments: boolean;
  appConfiguration: boolean;
  github: boolean;
}

export type AppScreenKey = keyof AppScreensConfig;

/**
 * Runtime UI configuration loaded from `/appConfig.json`.
 */
export interface AppConfig {
  appName: string;
  screens: AppScreensConfig;
}

/**
 * Fallback configuration used when `/appConfig.json` is missing or invalid.
 */
export const DEFAULT_APP_CONFIG: AppConfig = {
  appName: 'Platform',
  screens: {
    dashboard: true,
    applications: true,
    users: true,
    appAssignments: true,
    appConfiguration: true,
    github: true,
  },
};
