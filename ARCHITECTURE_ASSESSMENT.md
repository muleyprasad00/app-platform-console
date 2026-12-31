# Architecture Assessment: `app-platform-console` for Config-Driven UI

> **Status update: 2026-12-31.** Refreshed against current API and console source; see the status snapshot below.

---

## 1. Executive Summary

The Constix API and console now cover the requested simple project finance workflow. FastAPI exposes customer-scoped sales receipts, purchases, suppliers, workers/contractors, and payments alongside the existing projects, other expenses, and categories. `app-platform-api/constix.config.json` supplies the configured sidebar and page actions; API startup seeds it only when the registered Constix application's database configuration is empty.

The console reuses API-backed configured grids, forms, filters, and record details. The payment form can create a worker or contractor and select the new person in the current payment. Generated project codes and receipt, purchase, and payment numbers use configurable prefixes from the application configuration. Daily Progress and Attachments remain in the API but are omitted from the Constix sidebar. Attachment file transfer still requires external storage integration if that module is later enabled.

### Status snapshot

| Area | Status | Evidence / remaining work |
|---|---|---|
| Constix API | Implemented in source | Shared dependencies enforce application access, customer scope, and project membership. |
| Sales & Receipts | Implemented | Auto-numbered records, edit/detail, and project/date history filtering. |
| Purchases | Implemented | Supplier selection, payment status, project/date filtering, and separate expense records. |
| Payments | Implemented | Required project/person, worker or contractor type validation, and project/person/date history. |
| Workers & Contractors | Implemented | Add/edit/activate/deactivate and per-person payment history. |
| Suppliers | Implemented | Customer-scoped create/edit/status and purchase selection. |
| Other Expenses and categories | Implemented | Existing flow retained; default categories focus on costs outside purchases/payments. |
| Daily Progress and Attachments | Existing API preserved | Removed from the configured Constix sidebar; attachment bytes are not handled by the metadata API. |
| Console platform UI | Implemented | Login, dashboard, applications, users, configuration, and GitHub screens. |
| Config-driven UI framework | Implemented for this scope | API-backed grids/actions, detail drawer, filters, dynamic form options, and create-and-select support are used by Constix configuration. |
| Build/migration review | Completed locally | Angular production build and API OpenAPI import succeed; migration is current Alembic head and was not applied to a live database. |

---

## 2. Actual Project Structure

```text
src/app/
├── app.config.ts                                # Router + HttpClient + auth/loader interceptors
├── app.routes.ts                                # Catch-all '**' routes -> DynamicPageRenderer
├── core/
│   ├── guards/                                  # auth.guard.ts, admin.guard.ts, application.guard.ts
│   ├── interceptors/                            # auth.interceptor.ts, loader.interceptor.ts, loader-context.ts
│   ├── models/                                  # app-config.model.ts, auth.model.ts, platform.model.ts, grid-config-chat.model.ts
│   ├── services/                                # app-config.service.ts, application.service.ts, auth.service.ts,
│   │                                            # github.service.ts, grid-config-ai.service.ts, health.service.ts,
│   │                                            # loader.service.ts, user.service.ts
│   └── utils/api-error.util.ts
├── features/
│   ├── data-grid/                               # data-grid.ts (AG Grid v37 wrapper), mock-grid-data.ts
│   ├── grid-config-studio/                      # AI-assisted grid config drawer
│   └── page-rendering/
│       ├── dynamic-page-renderer/               # Resolves URL -> NavigationItem -> component via NgComponentOutlet
│       ├── configured-grid-page/                # Lazy-loaded wrapper around DataGrid + GridConfigStudio
│       └── configured-content-page/             # Minimal title/description placeholder renderer
├── layout/                                      # admin-layout, application-layout, header, sidebar, footer,
│                                                # navigation/dynamic-navigation.ts
├── pages/                                       # login, home/application-landing, dashboard, applications,
│                                                # users, configuration, github
└── shared/                                      # alert-message, confirm-dialog, global-loader
```

---

## 3. Existing Configuration Architecture

- **Loader & Cache**: `src/app/core/services/app-config.service.ts` fetches config via `ApplicationService.getApplicationConfig(appId)` (`GET /applications/{appId}/config`), caches it in a `Map` + Angular `signal`, deduplicates in-flight requests with `shareReplay`, and exposes `defaultConfig` as a computed signal.
- **Types**: `src/app/core/models/app-config.model.ts` defines `ApplicationConfiguration`, `ConfiguredApplicationMetadata`, `ConfiguredHome`, `ConfiguredLayout`, `NavigationItem`, `GridPageConfiguration`, and `GridDataRow`.
- **Validation**: `AppConfigService.normalizeConfig()` strictly validates `application`, `home`, `layout`, `defaultLandingPage`, `navigation` (including nested `children`, relative routes, string `roles`), and `grid` (`dataSource`, `columnDefs` with non-empty `field`).
- **Role Visibility**: `AppConfigService.isVisible(item, role)` and `DynamicNavigation.visibleItems` check `visible !== false` and `roles?.includes(role)`.
- **GitHub Config**: `src/app/pages/configuration/configuration.ts` edits raw JSON; saving `config.json` writes to the platform API, while other filenames commit to GitHub via `GitHubService`.

---

## 4. Routing Architecture

Defined in `src/app/app.routes.ts`:
- `/login` → `Login`
- `/home` → `AdminLayout` + `ApplicationLanding` (`authGuard`)
- `/apps/:appId/**` → `ApplicationLayout` + `DynamicPageRenderer` (`authGuard`, `applicationGuard`)
- `/**` → `AdminLayout` + `DynamicPageRenderer` (`authGuard`, `adminGuard`)

`DynamicPageRenderer` listens to `NavigationEnd`, strips `/apps/:appId/`, looks up the matching `NavigationItem` via `findNavigationPath()`, checks role visibility across ancestors, and mounts the component with `NgComponentOutlet`.

---

## 5. API Integration Architecture

- **Base URL**: `environment.apiUrl`
- **Interceptors**: `authInterceptor` attaches `Authorization: Bearer <token>`; `loaderInterceptor` drives `GlobalLoader` via `GLOBAL_LOADER_MESSAGE` `HttpContext`.
- **Auth**: `AuthService` stores JWT in `localStorage` under `app_platform_token`, caches `currentUser` in a signal, and exposes `isAuthenticated`, `isAdmin`, `isSuperAdmin`.
- **Error Handling**: `extractApiError()` in `core/utils/api-error.util.ts`.
- **Readiness**: `HttpClient` + `authInterceptor` + `extractApiError` are directly reusable for a generic `DynamicApiService`.

---

## 6. AG Grid Assessment

- **Packages**: `ag-grid-angular`, `ag-grid-community`, and `ag-grid-enterprise` are installed.
- **Wrapper**: `DataGrid` registers client-side row model, pagination, selection, CSV export, editors/filters, and Enterprise grouping/tool panels.
- **API integration**: `ConfiguredGridPage` can fetch configured API data through `DynamicApiService`, render rows, and invoke configured create/edit/delete actions. Mock datasets remain available when no API source is configured.
- **Remaining work**: validate paging and query parameter mapping against each API contract; the expense endpoint returns `{ items, total, page, page_size }`, while projects/categories/progress/attachments return arrays. Server-side AG Grid row model integration is not established.

---

## 7. Forms Assessment

A reusable reactive `DynamicFormDialog` now supports configured fields, basic validation, defaults, static options, and API-loaded select options. The missing part is page-level Constix configuration and complete create/edit flow wiring for each resource.

---

## 8. UI and Styling Architecture

- **No Angular Material** — pure standalone Angular components with custom SCSS, `styles.scss`, and reusable `AlertMessage`, `ConfirmDialog`, and `GlobalLoader`.
- Layout shell supports both `sidebar` and `topbar` orientations.

---

## 9. Authentication and Permission Assessment

The console has authentication, administrator, and application route guards plus role-aware navigation. The API applies bearer authentication and customer/application/project scope checks. UI role visibility is a usability control; backend dependencies remain the authorization boundary. Verify configured actions and role visibility against the API's distinct permissions, especially USER progress write access.

---

## 10. Dependency Assessment (`package.json`)

- Angular `^22.1.0` (`common`, `compiler`, `core`, `forms`, `platform-browser`, `router`)
- AG Grid `^37.0.0` (`angular`, `community`, `enterprise`)
- `rxjs ~7.8.0`, `tslib ^2.3.0`, `typescript ~6.0.2`, `vitest ^4.0.8`
- No chart library, no Material, no JSON schema library.

---

## 11. Gap Analysis Table

| Capability | Current status | Notes |
|---|---|---|
| Dynamic navigation and role visibility | Implemented | Config-driven routes and role filtering are present. |
| API data service | Implemented | Relative endpoint validation, query params, and grid response mapping are present. |
| Configured live grids | Partially implemented | API loading and actions exist; verify endpoint-specific filters/paging and response mapping. |
| Dynamic forms | Partially implemented | Reusable dialog and option loading exist; resource-specific form flows need configuration. |
| Detail renderer | Implemented as framework | Needs endpoint/page configuration and route parameter substitution validation. |
| Dashboard renderer | Implemented as framework | Needs Constix widget configuration and response-field mapping. |
| Constix UI configuration | Missing from this repository | No app config connects the console to `/api/v1/*`. |
| Attachment file transfer | Not implemented | API stores metadata and expects external storage integration. |
| Action permissions | Partially implemented | Navigation roles exist; verify each configured action and backend rule. |
| Configuration validation | Implemented | `AppConfigService` normalizes and validates supported configuration. |

---

## 12. Recommended Architecture (Framework Largely Implemented)

Keep `app.routes.ts`, `AuthService`, `authInterceptor`, `DynamicNavigation`, `ApplicationLanding`, and `DataGrid` unchanged. Extend `AppConfigService` and `app-config.model.ts` with:
- `ApiDataSourceConfig` (`endpoint`, `method`, `paginationMode`, `responseItemsPath`, `totalPath`, `queryParams`).
- `FormFieldConfig` (`name`, `label`, `type`, `required`, `min`, `max`, `optionsSource`).
- `PageActionConfig` (`id`, `label`, `method`, `endpoint`, `roles`, `confirmMessage`).
- `DashboardWidgetConfig` (`title`, `endpoint`, `valueField`, `format`).

---

## 13. Proposed New Files & Folders

```text
src/app/core/services/dynamic-api.service.ts
src/app/features/page-rendering/
├── dynamic-form-dialog/
├── dynamic-filter-bar/
├── configured-detail-page/
└── configured-dashboard-page/
```

---

## 14. Existing Files That May Need Modification

- `src/app/core/models/app-config.model.ts`
- `src/app/core/services/app-config.service.ts`
- `src/app/features/page-rendering/dynamic-page-renderer/dynamic-page-renderer.ts`
- `src/app/features/page-rendering/configured-grid-page/configured-grid-page.ts`

---

## 15. Implementation Risks & Considerations

1. **Security**: Restrict `dataSource.endpoint` to relative paths prefixed with `environment.apiUrl`.
2. **Backend Enforcement**: UI action hiding (`roles`) is for UX only; FastAPI enforces real authorization.
3. **Decimal Strings**: FastAPI serializes `Numeric(14, 2)` as strings (e.g., `"12500.50"`); format currency fields cleanly in AG Grid `valueFormatter` and form inputs.

---

## 16. Current Next Steps

1. Add the Constix application configuration in the designated UI configuration repository (or an explicitly agreed local location), covering Projects, Expenses, Categories, Daily Progress, Dashboard, and Attachments.
2. Map each screen's list/detail/create/update/archive actions to the documented `/api/v1` methods, including filters, pagination, response mappings, and role visibility.
3. Define the attachment storage workflow for upload/download; metadata endpoints alone do not transfer files.
4. Run API and console verification in the intended environment and record actual results, including database and deployment reachability.

