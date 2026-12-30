# AppPlatformConsole

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.1.4.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Deployment

### Docker

The project includes a multi-stage `Dockerfile` that builds the Angular app with Node.js 22 (`npm ci` + production build) and serves the compiled static files from `dist/app-platform-console/browser` using lightweight `nginx:alpine`.

#### Build the Docker image

```bash
docker build -t app-platform-console .
```

#### Run the Docker container

```bash
docker run -d -p 8080:80 --name app-platform-console app-platform-console
```

Then open `http://localhost:8080/` in your browser. Nginx is configured in `nginx.conf` to serve `index.html` for unknown routes, supporting Angular client-side routing.

### GitHub Pages (GitHub Actions)

Deployment is automated via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) and does not require Docker installed locally.

#### Required GitHub repository settings

1. **Enable GitHub Pages with Actions**
   - Go to **Settings → Pages → Build and deployment**.
   - Set **Source** to **GitHub Actions**.
2. **Allow workflow tag creation**
   - Go to **Settings → Actions → General → Workflow permissions**.
   - Ensure **Read and write permissions** is allowed (or keep default since the workflow explicitly requests minimum job-level permissions: `pages: write`, `id-token: write`, and `contents: write` only for the tagging job).
3. **Optional repository variables** (**Settings → Secrets and variables → Actions → Variables**)
   - `NODE_VERSION` (default: `22`)
   - `ANGULAR_OUTPUT_DIR` (default: `dist/app-platform-console/browser`)
   - `DOCKER_IMAGE_NAME` (default: `app-platform-console`)
   - `PAGES_BASE_HREF` (default: repository name, used as `--base-href "/<name>/"`)

#### Automatic deployment and manual runs

- Every push to the `main` branch triggers the workflow. Deployment proceeds only when `package.json` has a version that does not already have a matching Git tag:
  1. Validates that the Docker image builds cleanly with Docker Buildx.
  2. Installs dependencies with `npm ci` and builds Angular for production using `/<repository-name>/` as the base href.
  3. Copies `index.html` to `404.html` to support Angular client-side routing on GitHub Pages refresh.
  4. Deploys the static output to GitHub Pages.
  5. Creates and pushes the matching tag only after GitHub Pages deployment succeeds.
- You can also trigger a deployment manually from **Actions → Deploy Angular App → Run workflow**.
- Concurrency is configured to prevent overlapping deployments.

#### Semantic version tagging

Update the version in `package.json` (and commit the change) to request a deployment. The build syncs that manually selected version to `package-lock.json` and `src/environments/build-version.ts`. A matching `v<version>` tag is created only after deployment succeeds; a version that already has a tag is not deployed again. For example:

- Updating the package version to `1.0.10` deploys version `1.0.10` and then creates tag `v1.0.10`
- Updating code without changing to an unreleased package version does not deploy

Failed builds or deployments do not receive a release tag.

#### Verify deployment tags

Locally:

```bash
git fetch --tags
git tag --sort=-v:refname
```

Or on GitHub, open the repository's **Tags** / **Releases** section.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Configuration-driven navigation

The console loads each application's UI configuration from its
`{app_id}/config.json` file in the configured UI configuration repository,
through the existing `/api/configurations/...` API endpoints. The authenticated
user's home page starts with `GET /applications`, which returns only
applications accessible to that user; opening a card uses the application's
configured default landing page and navigation. The database remains the
source for application registration and user assignments, not UI configuration.

Navigation routes are relative to their application and can contain nested
items. Each item declares a `pageType` supported by the controlled page
renderer. Platform navigation items must set `roles` explicitly; those roles
control both visible navigation and direct-route access. Backend
application-access checks and administrator-only API dependencies remain
authoritative for data access and management operations.
The backend contains no per-application UI definitions. Register applications
and assignments in the existing platform database, and manage the corresponding
`config.json` files in the UI configuration repository.

The configuration for the database-designated default application controls the
platform shell. Add a `home` object to that application's UI configuration:

```json
{
  "home": {
    "sidebarRoles": ["super_admin", "admin"],
    "iconRoles": ["admin", "user"],
    "defaultViewByRole": {
      "super_admin": "dashboard",
      "admin": "dashboard",
      "user": "applications"
    }
  }
}
```

Add the role permissions to each platform navigation item using its configured
route. The app marked `is_default` in the platform database is the only app a
Super Admin may open; app registration and assignment remain managed in the
Applications screen.

For the requested platform access, set each navigation item's `roles` field
from the configuration repository:

| Navigation page | `roles` |
| --- | --- |
| Dashboard | `super_admin`, `admin` |
| Users | `super_admin`, `admin` |
| Applications | `super_admin`, `admin` |
| Configuration | `super_admin` |
| GitHub | `super_admin` |

### Configured AG Grid pages

The reusable AG Grid page renderer supports `pageType: "grid"` navigation
entries. Each grid page supplies its own `id`, label, relative route, icon,
`grid.dataSource`, `grid.columnDefs`, and `grid.options` in the application
configuration. Add the Employees and Products navigation entries and their grid
settings to the appropriate application's `config.json` in the separate UI
configuration repository. This application repository provides the reusable
grid renderer and local mock data only; it does not contain application UI config
files and does not change any existing application's configuration.

Grid rows are local mock data keyed by the configured `dataSource` (`employees`
or `products`); edits are in-memory only and do not call an API. Sorting,
filtering, pagination, row selection, editing, column management, grouping, and
CSV export are enabled through AG Grid configuration. Row grouping and the
columns/filters tool panel use AG Grid Enterprise and require a valid license for
production use. Set `agGridLicenseKey` in the appropriate environment
configuration for licensed deployments; do not commit a license key to source.
