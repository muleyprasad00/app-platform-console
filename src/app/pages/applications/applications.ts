import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ApplicationItem } from '../../core/models/platform.model';
import { ApplicationService } from '../../core/services/application.service';
import { AuthService } from '../../core/services/auth.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';

@Component({
  selector: 'app-applications',
  imports: [ReactiveFormsModule, AlertMessage],
  templateUrl: './applications.html',
  styleUrl: './applications.scss',
})
export class Applications implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly appService = inject(ApplicationService);
  protected readonly authService = inject(AuthService);

  protected readonly applications = signal<ApplicationItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly settingDefaultId = signal<string | null>(null);
  protected readonly showForm = signal(false);
  protected readonly editingAppId = signal<string | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  protected readonly form = this.fb.nonNullable.group({
    app_id: ['', [Validators.required]],
    name: ['', [Validators.required]],
    launch_url: ['', []],
    is_active: [true],
  });

  ngOnInit(): void {
    this.loadApplications();
  }

  protected loadApplications(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.appService.getApplications().subscribe({
      next: (data) => {
        this.applications.set(data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(this.extractError(err, 'Failed to load applications.'));
      },
    });
  }

  protected openCreateForm(): void {
    this.editingAppId.set(null);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.form.reset({
      app_id: '',
      name: '',
      launch_url: '',
      is_active: true,
    });
    this.showForm.set(true);
  }

  protected openEditForm(app: ApplicationItem): void {
    this.editingAppId.set(app.app_id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.form.reset({
      app_id: app.app_id,
      name: app.name,
      launch_url: app.launch_url ?? '',
      is_active: app.is_active,
    });
    this.showForm.set(true);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.editingAppId.set(null);
    this.errorMessage.set('');
  }

  protected onSubmit(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const raw = this.form.getRawValue();
    const editAppId = this.editingAppId();

    const payload = {
      app_id: raw.app_id.trim(),
      name: raw.name.trim(),
      launch_url: raw.launch_url.trim() || null,
      is_active: raw.is_active,
    };
    const request$ =
      editAppId === null
        ? this.appService.createApplication(payload)
        : this.appService.updateApplication(editAppId, payload);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.editingAppId.set(null);
        this.successMessage.set(
          editAppId === null
            ? 'Application created successfully.'
            : 'Application updated successfully.',
        );
        this.loadApplications();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(this.extractError(err, 'Failed to save application.'));
      },
    });
  }

  protected onSetDefault(app: ApplicationItem): void {
    if (app.is_default || !app.is_active || this.settingDefaultId()) {
      return;
    }

    this.settingDefaultId.set(app.app_id);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.appService.updateApplication(app.app_id, { is_default: true }).subscribe({
      next: () => {
        this.settingDefaultId.set(null);
        this.successMessage.set(`"${app.name}" is now the default application.`);
        this.loadApplications();
      },
      error: (err: unknown) => {
        this.settingDefaultId.set(null);
        this.errorMessage.set(
          this.extractError(err, 'Failed to set default application.'),
        );
      },
    });
  }

  protected onDelete(app: ApplicationItem): void {
    if (app.is_default) {
      return;
    }

    if (!window.confirm(`Delete application "${app.name}" (${app.app_id})?`)) {
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');

    this.appService.deleteApplication(app.app_id).subscribe({
      next: () => {
        this.successMessage.set('Application deleted successfully.');
        this.loadApplications();
      },
      error: (err: unknown) => {
        this.errorMessage.set(this.extractError(err, 'Failed to delete application.'));
      },
    });
  }

  private extractError(err: unknown, fallback: string): string {
    return extractApiError(err, fallback);
  }
}
