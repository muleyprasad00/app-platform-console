import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { ApplicationService } from '../../core/services/application.service';
import { AuthService } from '../../core/services/auth.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, AlertMessage],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly applicationService = inject(ApplicationService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected onSubmit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');

    this.authService
      .login(this.form.getRawValue())
      .pipe(
        switchMap(() => this.authService.loadCurrentUser()),
        switchMap((user) => {
          if (user.default_application_id == null) {
            return of(null);
          }
          return this.applicationService.getApplications().pipe(
            map(
              (applications) =>
                applications.find(
                  (application) => application.id === user.default_application_id,
                )?.app_id ?? null,
            ),
            catchError(() => of(null)),
          );
        }),
      )
      .subscribe({
        next: (defaultAppId) => {
          this.loading.set(false);
          void this.router.navigate(
            defaultAppId ? ['/apps', defaultAppId] : ['/'],
          );
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.authService.clearSession();
          this.errorMessage.set(
            extractApiError(
              err,
              'Unable to sign in. Please check your credentials and try again.',
            ),
          );
        },
      });
  }
}
