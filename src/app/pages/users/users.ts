import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { ApplicationItem, UserItem } from '../../core/models/platform.model';
import { ApplicationService } from '../../core/services/application.service';
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule, AlertMessage, ConfirmDialog],
  templateUrl: './users.html',
  styleUrl: './users.scss',
})
export class Users implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly appService = inject(ApplicationService);

  protected readonly isSuperAdmin = this.authService.isSuperAdmin;
  protected readonly users = signal<UserItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showForm = signal(false);
  protected readonly editingUserId = signal<number | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly pendingDelete = signal<UserItem | null>(null);
  protected readonly deleting = signal(false);

  protected readonly assigningUser = signal<UserItem | null>(null);
  protected readonly availableApps = signal<ApplicationItem[]>([]);
  protected readonly assignedAppIds = signal<Set<number>>(new Set());
  protected readonly defaultApplicationId = signal('');
  protected readonly loadingAssignments = signal(false);
  protected readonly savingAssignments = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: [''],
    role: ['user' as 'admin' | 'user', [Validators.required]],
    is_active: [true],
  });

  ngOnInit(): void {
    this.loadUsers();
  }

  protected loadUsers(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.userService.getUsers().subscribe({
      next: (data) => {
        this.users.set(data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(this.extractError(err, 'Failed to load users.'));
      },
    });
  }

  protected openCreateForm(): void {
    this.assigningUser.set(null);
    this.editingUserId.set(null);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.form.reset({
      name: '',
      email: '',
      password: '',
      role: 'user',
      is_active: true,
    });
    this.form.controls.password.setValidators([Validators.required, Validators.minLength(8)]);
    this.form.controls.password.updateValueAndValidity();
    this.showForm.set(true);
  }

  protected openEditForm(user: UserItem): void {
    this.assigningUser.set(null);
    this.editingUserId.set(user.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.form.reset({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role === 'admin' ? 'admin' : 'user',
      is_active: user.is_active,
    });
    this.form.controls.password.setValidators([Validators.minLength(8)]);
    this.form.controls.password.updateValueAndValidity();
    this.showForm.set(true);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.editingUserId.set(null);
    this.errorMessage.set('');
  }

  protected openAssignments(user: UserItem): void {
    this.showForm.set(false);
    this.editingUserId.set(null);
    this.assigningUser.set(user);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.loadingAssignments.set(true);

    forkJoin({
      apps: this.appService.getApplications(),
      assigned: this.userService.getUserApplications(user.id),
    }).subscribe({
      next: ({ apps, assigned }) => {
        this.availableApps.set(apps);
        this.assignedAppIds.set(new Set(assigned.map((item) => item.id)));
        const userDefaultId = user.default_application_id;
        this.defaultApplicationId.set(
          userDefaultId != null &&
            apps.some(
              (application) =>
                application.id === userDefaultId &&
                (application.is_default ||
                  assigned.some((assignedApplication) => assignedApplication.id === userDefaultId)),
            )
            ? userDefaultId.toString()
            : '',
        );
        this.loadingAssignments.set(false);
      },
      error: (err: unknown) => {
        this.loadingAssignments.set(false);
        this.errorMessage.set(this.extractError(err, 'Failed to load application assignments.'));
      },
    });
  }

  protected cancelAssignments(): void {
    this.assigningUser.set(null);
    this.assignedAppIds.set(new Set());
  }

  protected toggleAppAssignment(appId: number, checked: boolean): void {
    this.assignedAppIds.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(appId);
      } else {
        next.delete(appId);
      }
      return next;
    });
    if (!checked && this.defaultApplicationId() === appId.toString()) {
      this.defaultApplicationId.set('');
    }
  }

  protected selectDefaultApplication(application: ApplicationItem): void {
    if (application.is_default) {
      this.defaultApplicationId.set('');
      return;
    }

    this.assignedAppIds.update((current) => new Set(current).add(application.id));
    this.defaultApplicationId.set(application.id.toString());
  }

  protected saveAssignments(): void {
    const user = this.assigningUser();
    if (!user || this.savingAssignments()) {
      return;
    }

    this.savingAssignments.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const applicationIds = Array.from(this.assignedAppIds());
    const defaultApplicationId = this.defaultApplicationId();
    const assignmentPayload =
      this.authService.isSuperAdmin() || user.role !== 'user'
        ? {
            application_ids: applicationIds,
            default_application_id: defaultApplicationId
              ? Number(defaultApplicationId)
              : null,
          }
        : {
            default_application_id: defaultApplicationId
              ? Number(defaultApplicationId)
              : null,
          };
    this.userService
      .updateUser(user.id, assignmentPayload)
      .subscribe({
      next: (updatedUser) => {
        this.savingAssignments.set(false);
        this.assigningUser.set(null);
        this.users.update((current) =>
          current.map((item) => (item.id === updatedUser.id ? updatedUser : item)),
        );
        this.successMessage.set(`Updated applications for ${user.name}.`);
      },
      error: (err: unknown) => {
        this.savingAssignments.set(false);
        this.errorMessage.set(
          this.extractError(err, 'Failed to save application assignments.'),
        );
      },
      });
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
    const editId = this.editingUserId();

    const request$ =
      editId === null
        ? this.userService.createUser({
            name: raw.name.trim(),
            email: raw.email.trim(),
            password: raw.password,
            role: raw.role,
            is_active: raw.is_active,
          })
        : this.userService.updateUser(editId, {
            name: raw.name.trim(),
            email: raw.email.trim(),
            role: raw.role,
            is_active: raw.is_active,
            ...(raw.password ? { password: raw.password } : {}),
          });

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.editingUserId.set(null);
        this.successMessage.set(
          editId === null ? 'User created successfully.' : 'User updated successfully.',
        );
        this.loadUsers();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(this.extractError(err, 'Failed to save user.'));
      },
    });
  }

  protected onDelete(user: UserItem): void {
    this.pendingDelete.set(user);
  }

  protected cancelDelete(): void {
    if (!this.deleting()) this.pendingDelete.set(null);
  }

  protected confirmDelete(): void {
    const user = this.pendingDelete();
    if (!user || this.deleting()) return;

    this.errorMessage.set('');
    this.successMessage.set('');
    this.deleting.set(true);

    this.userService.deleteUser(user.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        if (this.assigningUser()?.id === user.id) {
          this.cancelAssignments();
        }
        this.successMessage.set('User deleted successfully.');
        this.loadUsers();
      },
      error: (err: unknown) => {
        this.deleting.set(false);
        this.errorMessage.set(this.extractError(err, 'Failed to delete user.'));
      },
    });
  }

  private extractError(err: unknown, fallback: string): string {
    return extractApiError(err, fallback);
  }
}
