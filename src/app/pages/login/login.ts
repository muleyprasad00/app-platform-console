import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';

import { AppConfigService } from '../../core/services/app-config.service';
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
  private readonly appConfigService = inject(AppConfigService);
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
        switchMap(() => this.appConfigService.loadConfig(true)),
      )
      .subscribe({
        next: () => {
          this.loading.set(false);
          void this.router.navigate(['/']);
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
