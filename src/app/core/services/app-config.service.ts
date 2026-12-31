import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';

import {
  ApplicationConfiguration,
  ConfiguredHome,
  GridApiDataSourceConfiguration,
  GridDataSourceMethod,
  GridDataSourceMode,
  GridPageConfiguration,
  GridPaginationConfiguration,
  GridResponseMappingConfiguration,
  NavigationItem,
  RecordNumberingConfiguration,
} from '../models/app-config.model';
import { ApplicationItem } from '../models/platform.model';
import { ApplicationService } from './application.service';

export const UI_CONFIG_FILENAME = 'config.json';

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private readonly applicationService = inject(ApplicationService);
  private readonly cache = new Map<string, ApplicationConfiguration>();
  private readonly inFlight = new Map<string, Observable<ApplicationConfiguration>>();
  private readonly activeRequest = new Map<string, number>();
  private defaultApplicationRequest: Observable<string> | null = null;
  private requestSequence = 0;

  private readonly configurationsSignal = signal<Record<string, ApplicationConfiguration>>({});
  private readonly defaultApplicationIdSignal = signal<string | null>(null);
  readonly defaultApplicationId = this.defaultApplicationIdSignal.asReadonly();
  readonly defaultConfig = computed(() => {
    const appId = this.defaultApplicationIdSignal();
    return appId ? (this.configurationsSignal()[appId] ?? null) : null;
  });
  loadConfig(appId: string, force = false): Observable<ApplicationConfiguration> {
    if (!appId.trim()) {
      throw new Error('An application ID is required to load configuration.');
    }

    const cached = this.cache.get(appId);
    if (cached && !force) {
      this.setCachedConfig(appId, cached);
      return of(cached);
    }

    const inFlight = this.inFlight.get(appId);
    if (inFlight && !force) {
      const requestId = this.activeRequest.get(appId);
      return inFlight.pipe(
        tap((config) => {
          if (this.activeRequest.get(appId) === requestId) {
            this.setCachedConfig(appId, config);
          }
        }),
      );
    }

    const requestId = ++this.requestSequence;
    this.activeRequest.set(appId, requestId);

    let request$: Observable<ApplicationConfiguration>;
    request$ = this.applicationService.getApplicationConfig(appId).pipe(
      map((response) => this.normalizeConfig(appId, response.config)),
      tap((config) => {
        if (this.activeRequest.get(appId) === requestId) {
          this.cache.set(appId, config);
          this.setCachedConfig(appId, config);
        }
      }),
      finalize(() => {
        if (this.inFlight.get(appId) === request$) {
          this.inFlight.delete(appId);
        }
        if (this.activeRequest.get(appId) === requestId) {
          this.activeRequest.delete(appId);
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.inFlight.set(appId, request$);
    return request$;
  }

  loadDefaultConfig(force = false): Observable<ApplicationConfiguration> {
    return this.resolveDefaultApplicationId().pipe(
      switchMap((appId) => this.loadConfig(appId, force)),
    );
  }

  resetConfig(appId?: string): void {
    if (appId) {
      this.cache.delete(appId);
      this.inFlight.delete(appId);
      this.activeRequest.delete(appId);
      this.defaultApplicationRequest = null;
      if (this.defaultApplicationIdSignal() === appId) {
        this.defaultApplicationIdSignal.set(null);
      }
    } else {
      this.cache.clear();
      this.inFlight.clear();
      this.activeRequest.clear();
      this.defaultApplicationRequest = null;
      this.defaultApplicationIdSignal.set(null);
    }
    if (appId) {
      this.configurationsSignal.update((configs) => {
        const next = { ...configs };
        delete next[appId];
        return next;
      });
    } else {
      this.configurationsSignal.set({});
    }
  }

  validateConfig(appId: string, raw: unknown): ApplicationConfiguration {
    return this.normalizeConfig(appId, raw);
  }

  cacheConfig(appId: string, raw: unknown): ApplicationConfiguration {
    const config = this.validateConfig(appId, raw);
    this.inFlight.delete(appId);
    this.activeRequest.delete(appId);
    this.cache.set(appId, config);
    this.setCachedConfig(appId, config);
    return config;
  }

  isVisible(item: NavigationItem, role: string | undefined): boolean {
    return item.visible !== false && (!item.roles?.length || (!!role && item.roles.includes(role)));
  }

  flattenNavigation(items: NavigationItem[]): NavigationItem[] {
    return items.flatMap((item) => [item, ...this.flattenNavigation(item.children ?? [])]);
  }

  findNavigationPath(
    items: NavigationItem[],
    route: string,
    ancestors: NavigationItem[] = [],
  ): NavigationItem[] | null {
    for (const item of items) {
      const currentPath = [...ancestors, item];
      if (this.normalizeRoute(item.route) === this.normalizeRoute(route)) {
        return currentPath;
      }
      const childPath = this.findNavigationPath(item.children ?? [], route, currentPath);
      if (childPath) {
        return childPath;
      }
    }
    return null;
  }

  private normalizeConfig(appId: string, raw: unknown): ApplicationConfiguration {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`Configuration for "${appId}" must be a JSON object.`);
    }

    const record = raw as Record<string, unknown>;
    const navigation = this.normalizeNavigation(record['navigation'], appId);
    const application = this.normalizeMetadata(record['application'], appId);
    const home = this.normalizeHome(record['home'], appId);
    const layout = this.normalizeLayout(record['layout'], appId);
    const numbering = this.normalizeNumbering(record['numbering'], appId);
    const defaultLandingPage = record['defaultLandingPage'];

    if (typeof defaultLandingPage !== 'string' || !defaultLandingPage.trim()) {
      throw new Error(`Configuration for "${appId}" is missing defaultLandingPage.`);
    }

    if (
      !this.flattenNavigation(navigation).some(
        (item) => item.id === defaultLandingPage || item.route === defaultLandingPage,
      )
    ) {
      throw new Error(
        `The default landing page "${defaultLandingPage}" is not present in "${appId}" navigation.`,
      );
    }

    return {
      application,
      home,
      layout,
      defaultLandingPage,
      navigation,
      ...(numbering ? { numbering } : {}),
    };
  }

  private normalizeNumbering(
    value: unknown,
    appId: string,
  ): RecordNumberingConfiguration | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Numbering settings for "${appId}" must be an object.`);
    }

    const record = value as Record<string, unknown>;
    const keys = [
      'projectCodePrefix',
      'salesReceiptPrefix',
      'purchasePrefix',
      'paymentPrefix',
    ] as const;
    const normalized: RecordNumberingConfiguration = {};
    for (const key of keys) {
      const prefix = record[key];
      if (prefix === undefined) {
        continue;
      }
      if (typeof prefix !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/.test(prefix.trim())) {
        throw new Error(
          `Numbering prefix "${key}" for "${appId}" must contain 1 to 16 letters, digits, underscores, or hyphens and start with a letter or digit.`,
        );
      }
      normalized[key] = prefix.trim().toUpperCase();
    }
    return normalized;
  }

  private normalizeHome(value: unknown, appId: string): ConfiguredHome | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Home settings for "${appId}" must be an object.`);
    }

    const record = value as Record<string, unknown>;
    const sidebarRoles = record['sidebarRoles'];
    const iconRoles = record['iconRoles'];
    const defaultViewByRole = record['defaultViewByRole'];
    if (!Array.isArray(sidebarRoles) || !sidebarRoles.every((role) => typeof role === 'string')) {
      throw new Error(`Home sidebar roles for "${appId}" must be an array of strings.`);
    }
    if (!Array.isArray(iconRoles) || !iconRoles.every((role) => typeof role === 'string')) {
      throw new Error(`Home icon roles for "${appId}" must be an array of strings.`);
    }
    if (
      !defaultViewByRole ||
      typeof defaultViewByRole !== 'object' ||
      Array.isArray(defaultViewByRole)
    ) {
      throw new Error(`Home views for "${appId}" must map roles to views.`);
    }

    const views = Object.fromEntries(
      Object.entries(defaultViewByRole).map(([role, view]) => {
        if (view !== 'dashboard' && view !== 'applications') {
          throw new Error(`Home view for role "${role}" in "${appId}" is invalid.`);
        }
        return [role, view];
      }),
    ) as ConfiguredHome['defaultViewByRole'];
    return { sidebarRoles, iconRoles, defaultViewByRole: views };
  }

  private setCachedConfig(appId: string, config: ApplicationConfiguration): void {
    this.configurationsSignal.update((configs) => ({ ...configs, [appId]: config }));
  }

  private resolveDefaultApplicationId(): Observable<string> {
    const cachedId = this.defaultApplicationIdSignal();
    if (cachedId) {
      return of(cachedId);
    }
    if (this.defaultApplicationRequest) {
      return this.defaultApplicationRequest;
    }

    let request$: Observable<string>;
    request$ = this.applicationService.getApplications().pipe(
      map((applications: ApplicationItem[]) => {
        const defaultApplication = applications.find((application) => application.is_default);
        if (!defaultApplication) {
          throw new Error('No default application is registered in the platform.');
        }
        return defaultApplication.app_id;
      }),
      tap((appId) => this.defaultApplicationIdSignal.set(appId)),
      finalize(() => {
        if (this.defaultApplicationRequest === request$) {
          this.defaultApplicationRequest = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.defaultApplicationRequest = request$;
    return request$;
  }

  private normalizeRoute(route: string): string {
    return route.replace(/^\/+|\/+$/g, '');
  }

  private normalizeMetadata(
    value: unknown,
    appId: string,
  ): ApplicationConfiguration['application'] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Configuration for "${appId}" is missing application metadata.`);
    }
    const record = value as Record<string, unknown>;
    const showInLauncher = record['showInLauncher'];
    if (showInLauncher !== undefined && typeof showInLauncher !== 'boolean') {
      throw new Error(
        `Configuration field "application.showInLauncher" in "${appId}" must be a boolean.`,
      );
    }
    return {
      name: this.readOptionalString(record['name'], 'application.name', appId),
      icon: this.readOptionalString(record['icon'], 'application.icon', appId),
      description: this.readOptionalString(record['description'], 'application.description', appId),
      showInLauncher,
    };
  }

  private normalizeLayout(value: unknown, appId: string): ApplicationConfiguration['layout'] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Configuration for "${appId}" is missing layout settings.`);
    }
    const type = (value as Record<string, unknown>)['type'];
    if (type !== 'sidebar' && type !== 'topbar') {
      throw new Error(`Configuration for "${appId}" has an unsupported layout type.`);
    }
    return { type };
  }

  private normalizeNavigation(value: unknown, appId: string): NavigationItem[] {
    if (!Array.isArray(value) || value.length === 0) {
      throw new Error(`Configuration for "${appId}" must include navigation items.`);
    }
    return value.map((item, index) => this.normalizeNavigationItem(item, appId, index));
  }

  private normalizeNavigationItem(value: unknown, appId: string, index: number): NavigationItem {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Navigation item ${index + 1} in "${appId}" is invalid.`);
    }

    const record = value as Record<string, unknown>;
    const id = this.readRequiredString(record['id'], 'id', appId);
    const label = this.readRequiredString(record['label'], 'label', appId);
    const route = this.readRequiredString(record['route'], 'route', appId);
    const pageType = this.readRequiredString(record['pageType'], 'pageType', appId);
    const roles = record['roles'];
    const children = record['children'];
    const visible = record['visible'];
    const grid = pageType === 'grid' ? this.normalizeGrid(record['grid'], id, appId) : undefined;
    const dashboard =
      pageType === 'configured-dashboard' &&
      record['dashboard'] &&
      typeof record['dashboard'] === 'object'
        ? (record['dashboard'] as NavigationItem['dashboard'])
        : undefined;
    const detail =
      pageType === 'detail' && record['detail'] && typeof record['detail'] === 'object'
        ? (record['detail'] as NavigationItem['detail'])
        : undefined;

    if (route.startsWith('/') || route.split('/').some((part) => part === '..')) {
      throw new Error(`Navigation route "${route}" in "${appId}" must be relative.`);
    }
    if (
      roles !== undefined &&
      (!Array.isArray(roles) || !roles.every((role) => typeof role === 'string'))
    ) {
      throw new Error(`Navigation roles for "${id}" in "${appId}" must be strings.`);
    }
    if (children !== undefined && !Array.isArray(children)) {
      throw new Error(`Navigation children for "${id}" in "${appId}" must be an array.`);
    }
    if (visible !== undefined && typeof visible !== 'boolean') {
      throw new Error(`Navigation visibility for "${id}" in "${appId}" must be a boolean.`);
    }

    return {
      id,
      label,
      route,
      pageType,
      icon: this.readOptionalString(record['icon'], 'icon', appId),
      visible: visible === undefined ? true : visible,
      roles: roles as string[] | undefined,
      title: this.readOptionalString(record['title'], 'title', appId),
      description: this.readOptionalString(record['description'], 'description', appId),
      grid,
      ...(dashboard ? { dashboard } : {}),
      ...(detail ? { detail } : {}),
      children: children?.map((child, childIndex) =>
        this.normalizeNavigationItem(child, appId, childIndex),
      ),
    };
  }

  private normalizeGrid(value: unknown, itemId: string, appId: string): GridPageConfiguration {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Grid page "${itemId}" in "${appId}" is missing grid settings.`);
    }

    const record = value as Record<string, unknown>;
    const rawDataSource = record['dataSource'];
    const rawApi = record['api'];
    const rawLegacyMode = record['mode'];
    const columnDefs = record['columnDefs'];
    const options = record['options'];

    // Validate legacy top-level mode only when present; api.mode is authoritative when api exists.
    if (rawLegacyMode !== undefined && rawApi === undefined) {
      this.normalizeGridMode(rawLegacyMode, itemId, appId);
    }

    const api = rawApi !== undefined ? this.normalizeGridApi(rawApi, itemId, appId) : undefined;
    const dataSource =
      rawDataSource !== undefined
        ? this.readRequiredString(rawDataSource, 'grid.dataSource', appId)
        : api
          ? api.endpoint
          : this.readRequiredString(rawDataSource, 'grid.dataSource', appId);

    if (
      !Array.isArray(columnDefs) ||
      columnDefs.length === 0 ||
      !columnDefs.every(
        (column) =>
          !!column &&
          typeof column === 'object' &&
          !Array.isArray(column) &&
          typeof (column as Record<string, unknown>)['field'] === 'string' &&
          !!((column as Record<string, unknown>)['field'] as string).trim(),
      )
    ) {
      throw new Error(
        `Grid page "${itemId}" in "${appId}" must define columns with non-empty fields.`,
      );
    }
    if (
      options !== undefined &&
      (!options || typeof options !== 'object' || Array.isArray(options))
    ) {
      throw new Error(`Grid options for "${itemId}" in "${appId}" must be an object.`);
    }

    return {
      dataSource,
      ...(api ? { api } : {}),
      ...(Array.isArray(record['actions'])
        ? { actions: record['actions'] as GridPageConfiguration['actions'] }
        : {}),
      columnDefs: columnDefs as GridPageConfiguration['columnDefs'],
      options: options as GridPageConfiguration['options'],
    };
  }

  private normalizeGridApi(
    value: unknown,
    itemId: string,
    appId: string,
  ): GridApiDataSourceConfiguration {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Grid API data source for "${itemId}" in "${appId}" must be an object.`);
    }

    const record = value as Record<string, unknown>;
    const endpoint = this.normalizeRelativeEndpoint(record['endpoint'], itemId, appId);
    const method = this.normalizeGridMethod(record['method'], itemId, appId);
    const mode =
      record['mode'] !== undefined
        ? this.normalizeGridMode(record['mode'], itemId, appId)
        : 'client';
    const pagination =
      record['pagination'] !== undefined
        ? this.normalizeGridPagination(record['pagination'], itemId, appId)
        : this.defaultGridPagination();
    const responseMapping =
      record['responseMapping'] !== undefined
        ? this.normalizeGridResponseMapping(record['responseMapping'], itemId, appId)
        : undefined;

    if (mode === 'server' && pagination.enabled) {
      if (!responseMapping?.itemsPath || !responseMapping?.totalPath) {
        throw new Error(
          `Server-mode grid "${itemId}" in "${appId}" with pagination enabled must define both responseMapping.itemsPath and responseMapping.totalPath.`,
        );
      }
    }

    return {
      endpoint,
      method,
      mode,
      pagination,
      ...(responseMapping ? { responseMapping } : {}),
    };
  }

  private normalizeRelativeEndpoint(value: unknown, itemId: string, appId: string): string {
    const endpoint = this.readRequiredString(value, `grid.api.endpoint (${itemId})`, appId);
    if (
      endpoint.includes('://') ||
      endpoint.startsWith('//') ||
      !endpoint.startsWith('/') ||
      endpoint.split('/').some((part) => part === '..')
    ) {
      throw new Error(
        `Grid API endpoint "${endpoint}" for "${itemId}" in "${appId}" must be a relative path starting with "/".`,
      );
    }
    return endpoint;
  }

  private normalizeGridMethod(value: unknown, itemId: string, appId: string): GridDataSourceMethod {
    if (value === undefined) {
      return 'GET';
    }
    if (typeof value !== 'string' || value.trim().toUpperCase() !== 'GET') {
      throw new Error(`Grid API method for "${itemId}" in "${appId}" must be "GET".`);
    }
    return 'GET';
  }

  private normalizeGridMode(value: unknown, itemId: string, appId: string): GridDataSourceMode {
    if (value !== 'client' && value !== 'server') {
      throw new Error(`Grid mode for "${itemId}" in "${appId}" must be "client" or "server".`);
    }
    return value;
  }

  private normalizeGridPagination(
    value: unknown,
    itemId: string,
    appId: string,
  ): GridPaginationConfiguration {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Grid pagination for "${itemId}" in "${appId}" must be an object.`);
    }

    const record = value as Record<string, unknown>;
    const defaults = this.defaultGridPagination();
    const enabled = record['enabled'] === undefined ? defaults.enabled : record['enabled'];
    if (typeof enabled !== 'boolean') {
      throw new Error(`Grid pagination "enabled" for "${itemId}" in "${appId}" must be a boolean.`);
    }

    const pageSize = record['pageSize'] === undefined ? defaults.pageSize : record['pageSize'];
    if (
      typeof pageSize !== 'number' ||
      !Number.isInteger(pageSize) ||
      pageSize <= 0 ||
      pageSize > 100
    ) {
      throw new Error(
        `Grid pagination "pageSize" for "${itemId}" in "${appId}" must be a positive integer <= 100.`,
      );
    }

    const pageSizeOptions =
      record['pageSizeOptions'] === undefined
        ? defaults.pageSizeOptions
        : record['pageSizeOptions'];
    if (
      !Array.isArray(pageSizeOptions) ||
      pageSizeOptions.length === 0 ||
      !pageSizeOptions.every(
        (size) => typeof size === 'number' && Number.isInteger(size) && size > 0 && size <= 100,
      )
    ) {
      throw new Error(
        `Grid pagination "pageSizeOptions" for "${itemId}" in "${appId}" must be a non-empty array of positive integers <= 100.`,
      );
    }
    if (new Set(pageSizeOptions).size !== pageSizeOptions.length) {
      throw new Error(
        `Grid pagination "pageSizeOptions" for "${itemId}" in "${appId}" must contain unique values.`,
      );
    }
    if (!pageSizeOptions.includes(pageSize)) {
      throw new Error(
        `Grid pagination "pageSize" (${pageSize}) for "${itemId}" in "${appId}" must be included in pageSizeOptions.`,
      );
    }

    return {
      enabled,
      pageSize,
      pageSizeOptions,
    };
  }

  private normalizeGridResponseMapping(
    value: unknown,
    itemId: string,
    appId: string,
  ): GridResponseMappingConfiguration {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`Grid responseMapping for "${itemId}" in "${appId}" must be an object.`);
    }

    const record = value as Record<string, unknown>;
    const itemsPath = this.readOptionalString(
      record['itemsPath'],
      `grid.responseMapping.itemsPath (${itemId})`,
      appId,
    );
    const totalPath = this.readOptionalString(
      record['totalPath'],
      `grid.responseMapping.totalPath (${itemId})`,
      appId,
    );

    if (itemsPath !== undefined && !itemsPath) {
      throw new Error(
        `Grid responseMapping "itemsPath" for "${itemId}" in "${appId}" cannot be empty.`,
      );
    }
    if (totalPath !== undefined && !totalPath) {
      throw new Error(
        `Grid responseMapping "totalPath" for "${itemId}" in "${appId}" cannot be empty.`,
      );
    }

    return {
      ...(itemsPath !== undefined ? { itemsPath } : {}),
      ...(totalPath !== undefined ? { totalPath } : {}),
    };
  }

  private defaultGridPagination(): GridPaginationConfiguration {
    return {
      enabled: true,
      pageSize: 20,
      pageSizeOptions: [10, 20, 50, 100],
    };
  }

  private readRequiredString(value: unknown, field: string, appId: string): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Configuration field "${field}" in "${appId}" must be a non-empty string.`);
    }
    return value.trim();
  }

  private readOptionalString(value: unknown, field: string, appId: string): string | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }
    if (typeof value !== 'string') {
      throw new Error(`Configuration field "${field}" in "${appId}" must be a string.`);
    }
    return value.trim();
  }
}
