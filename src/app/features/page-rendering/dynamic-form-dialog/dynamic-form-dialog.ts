import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';

import type {
  FormFieldConfiguration,
  FormFieldOption,
} from '../../../core/models/app-config.model';
import { DynamicApiService } from '../../../core/services/dynamic-api.service';

@Component({
  selector: 'app-dynamic-form-dialog',
  imports: [ReactiveFormsModule],
  templateUrl: './dynamic-form-dialog.html',
  styleUrl: './dynamic-form-dialog.scss',
})
export class DynamicFormDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dynamicApi = inject(DynamicApiService);

  readonly title = input.required<string>();
  readonly fields = input.required<FormFieldConfiguration[]>();
  readonly initialValue = input<Record<string, unknown>>({});
  readonly submitLabel = input('Save');
  readonly saving = input(false);
  readonly errorMessage = input('');

  readonly submitted = output<Record<string, unknown>>();
  readonly closed = output<void>();

  protected form!: FormGroup;
  protected readonly dynamicOptions = signal<Record<string, FormFieldOption[]>>({});

  ngOnInit(): void {
    const controls: Record<string, unknown> = {};
    const initial = this.initialValue();

    for (const field of this.fields()) {
      const validators: ValidatorFn[] = [];
      if (field.required) {
        validators.push(Validators.required);
      }
      if (field.min !== undefined) {
        validators.push(Validators.min(field.min));
      }
      if (field.max !== undefined) {
        validators.push(Validators.max(field.max));
      }
      const value = initial[field.name] ?? field.defaultValue ?? '';
      controls[field.name] = [value, validators];

      if (field.optionsSource) {
        const source = field.optionsSource;
        this.dynamicApi
          .sendRequest<Record<string, unknown>[]>('GET' as 'POST', source.endpoint)
          .subscribe({
            next: (items) => {
              if (!Array.isArray(items)) {
                return;
              }
              const mapped: FormFieldOption[] = items.map((item) => ({
                label: String(item[source.labelField] ?? ''),
                value: item[source.valueField] as string | number | boolean,
              }));
              this.dynamicOptions.update((current) => ({
                ...current,
                [field.name]: mapped,
              }));
            },
          });
      }
    }

    this.form = this.fb.group(controls);
  }

  protected optionsFor(field: FormFieldConfiguration): FormFieldOption[] {
    return this.dynamicOptions()[field.name] ?? field.options ?? [];
  }

  protected onSubmit(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit(this.form.getRawValue() as Record<string, unknown>);
  }

  protected onCancel(): void {
    this.closed.emit();
  }
}
