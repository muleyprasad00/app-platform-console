import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { ApplicationItem } from '../../core/models/platform.model';
import { ApplicationService } from '../../core/services/application.service';
import { AuthService } from '../../core/services/auth.service';
import { HealthService } from '../../core/services/health.service';
import { UserService } from '../../core/services/user.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, AlertMessage],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly healthService = inject(HealthService);
  private readonly appService = inject(ApplicationService);
  private readonly userService = inject(UserService);
  protected readonly authService = inject(AuthService);

  protected readonly loading = signal(true);
  protected readonly checkingHealth = signal(false);
  protected readonly apiStatus = signal('checking');
  protected readonly apiMessage = signal('Checking API health...');
  protected readonly dbStatus = signal('checking');
  protected readonly dbMessage = signal('Checking database connectivity...');
  protected readonly applications = signal<ApplicationItem[]>([]);
  protected readonly usersCount = signal<number | null>(null);
  protected readonly defaultAppName = signal<string>('None');
  protected readonly errorMessage = signal('');

  protected launchUrl(app: ApplicationItem): string | null {
    const value = app.launch_url?.trim();
    if (!value) {
      return null;
    }

    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch {
      return null;
    }
  }

  ngOnInit(): void {
    this.loadOverview();
  }

  protected checkHealth(): void {
    this.checkingHealth.set(true);
    this.apiStatus.set('checking');
    this.apiMessage.set('Checking API health...');
    this.dbStatus.set('checking');
    this.dbMessage.set('Checking database connectivity...');

    forkJoin({
      health: this.healthService
        .getApiHealth()
        .pipe(
          catchError((err: unknown) =>
            of({ error: extractApiError(err, 'API health check failed.') }),
          ),
        ),
      db: this.healthService
        .getDatabaseHealth()
        .pipe(
          catchError((err: unknown) =>
            of({ error: extractApiError(err, 'Database health check failed.') }),
          ),
        ),
    }).subscribe(({ health, db }) => {
      this.applyHealthResult(health, db);
      this.checkingHealth.set(false);
    });
  }

  protected loadOverview(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.apiStatus.set('checking');
    this.apiMessage.set('Checking API health...');
    this.dbStatus.set('checking');
    this.dbMessage.set('Checking database connectivity...');

    const currentUser$ = this.authService.currentUser()
      ? of(this.authService.currentUser())
      : this.authService.loadCurrentUser().pipe(catchError(() => of(null)));

    currentUser$.subscribe({
      next: (user) => {
        if (user?.role !== 'admin') {
          this.appService.getApplications().subscribe({
            next: (applications) => {
              this.applications.set(applications);
              this.loading.set(false);
            },
            error: (err: unknown) => {
              this.errorMessage.set(
                extractApiError(err, 'Could not load your assigned applications.'),
              );
              this.loading.set(false);
            },
          });
          return;
        }

        forkJoin({
          health: this.healthService
            .getApiHealth()
            .pipe(
              catchError((err: unknown) =>
                of({ error: extractApiError(err, 'API health check failed.') }),
              ),
            ),
          db: this.healthService
            .getDatabaseHealth()
            .pipe(
              catchError((err: unknown) =>
                of({ error: extractApiError(err, 'Database health check failed.') }),
              ),
            ),
          applications: this.appService
            .getApplications()
            .pipe(catchError(() => of(null))),
          users: this.userService.getUsers().pipe(catchError(() => of(null))),
        }).subscribe({
          next: ({ health, db, applications, users }) => {
            this.applyHealthResult(health, db);

            if (applications) {
              this.applications.set(applications);
              const defaultApp = applications.find((app) => app.is_default);
              this.defaultAppName.set(defaultApp ? defaultApp.name : 'None');
            } else {
              this.applications.set([]);
              this.defaultAppName.set('—');
              this.errorMessage.set('Could not load applications from the backend API.');
            }

            this.usersCount.set(users ? users.length : null);
            this.loading.set(false);
          },
          error: () => {
            this.errorMessage.set('Failed to load dashboard data.');
            this.loading.set(false);
          },
        });
      },
      error: () => {
        this.errorMessage.set('Failed to load dashboard data.');
        this.loading.set(false);
      },
    });
  }

  private applyHealthResult(
    health: { status: string; message: string } | { error: string },
    db: { status: string; database: string } | { error: string },
  ): void {
    if ('error' in health) {
      this.apiStatus.set('unavailable');
      this.apiMessage.set(health.error);
    } else {
      this.apiStatus.set(health.status);
      this.apiMessage.set(health.message);
    }

    if ('error' in db) {
      this.dbStatus.set('unavailable');
      this.dbMessage.set(db.error);
    } else {
      this.dbStatus.set(db.database);
      this.dbMessage.set(`Status: ${db.status}`);
    }
  }
}
