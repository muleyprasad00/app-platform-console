import { DestroyRef, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs';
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
import { extractApiError } from '../../../core/utils/api-error.util';

@Component({
  selector: 'app-dynamic-form-dialog',
  imports: [ReactiveFormsModule],
  templateUrl: './dynamic-form-dialog.html',
  styleUrl: './dynamic-form-dialog.scss',
})
export class DynamicFormDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dynamicApi = inject(DynamicApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly optionLoadSequence = new Map<string, number>();

  readonly title = input.required<string>();
  readonly fields = input.required<FormFieldConfiguration[]>();
  readonly initialValue = input<Record<string, unknown>>({});
  readonly submitLabel = input('Save');
  readonly saving = input(false);
  readonly errorMessage = input('');

  readonly submitted = output<Record<string, unknown>>();
  readonly closed = output<void>();

  protected form!: FormGroup;
  protected createForm!: FormGroup;
  protected readonly dynamicOptions = signal<Record<string, FormFieldOption[]>>({});
  protected readonly creatingOptionFor = signal<FormFieldConfiguration | null>(null);
  protected readonly createOptionError = signal('');
  protected readonly creatingOption = signal(false);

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
    }

    this.form = this.fb.group(controls);
    for (const field of this.fields()) {
      const filterBy = field.optionsSource?.filterBy;
      if (!field.optionsSource) {
        continue;
      }
      if (!filterBy) {
        this.loadOptions(field);
        continue;
      }

      const filterControl = this.form.get(filterBy.field);
      if (!filterControl) {
        continue;
      }
      let firstValue = true;
      filterControl.valueChanges
        .pipe(startWith(filterControl.value), takeUntilDestroyed(this.destroyRef))
        .subscribe((value: unknown) => {
          if (!firstValue) {
            this.form.get(field.name)?.reset('', { emitEvent: false });
          }
          firstValue = false;
          if ((typeof value === 'string' && value.trim()) || typeof value === 'number') {
            this.loadOptions(field, String(value));
          } else {
            this.optionLoadSequence.set(
              field.name,
              (this.optionLoadSequence.get(field.name) ?? 0) + 1,
            );
            this.setOptions(field.name, []);
          }
        });
    }
  }

  private loadOptions(field: FormFieldConfiguration, filterValue?: string): void {
    const source = field.optionsSource;
    if (!source) {
      return;
    }
    const requestId = (this.optionLoadSequence.get(field.name) ?? 0) + 1;
    this.optionLoadSequence.set(field.name, requestId);
    this.setOptions(field.name, []);
    let endpoint = source.endpoint;
    if (source.filterBy && filterValue !== undefined) {
      const separator = endpoint.includes('?') ? '&' : '?';
      endpoint += `${separator}${encodeURIComponent(source.filterBy.queryParam)}=${encodeURIComponent(filterValue)}`;
    }

    this.dynamicApi
      .sendRequest<Record<string, unknown>[]>('GET', endpoint)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          if (requestId !== this.optionLoadSequence.get(field.name) || !Array.isArray(items)) {
            return;
          }
          this.setOptions(
            field.name,
            items.map((item) => ({
              label: String(item[source.labelField] ?? ''),
              value: item[source.valueField] as string | number | boolean,
            })),
          );
        },
      });
  }

  private setOptions(fieldName: string, options: FormFieldOption[]): void {
    this.dynamicOptions.update((current) => ({ ...current, [fieldName]: options }));
  }

  protected optionsFor(field: FormFieldConfiguration): FormFieldOption[] {
    return this.dynamicOptions()[field.name] ?? field.options ?? [];
  }

  protected startOptionCreate(field: FormFieldConfiguration): void {
    const create = field.optionsSource?.create;
    if (!create) {
      return;
    }
    const controls: Record<string, unknown> = {};
    for (const createField of create.fields) {
      const validators: ValidatorFn[] = [];
      if (createField.required) {
        validators.push(Validators.required);
      }
      if (createField.min !== undefined) {
        validators.push(Validators.min(createField.min));
      }
      if (createField.max !== undefined) {
        validators.push(Validators.max(createField.max));
      }
      controls[createField.name] = [createField.defaultValue ?? '', validators];
    }
    this.createForm = this.fb.group(controls);
    this.creatingOptionFor.set(field);
    this.createOptionError.set('');
  }

  protected cancelOptionCreate(): void {
    this.creatingOptionFor.set(null);
    this.createOptionError.set('');
  }

  protected saveCreatedOption(): void {
    const field = this.creatingOptionFor();
    const create = field?.optionsSource?.create;
    if (!field || !create || !this.createForm || this.createForm.invalid || this.creatingOption()) {
      this.createForm?.markAllAsTouched();
      return;
    }

    this.creatingOption.set(true);
    this.createOptionError.set('');
    this.dynamicApi
      .sendRequest<Record<string, unknown>>('POST', create.endpoint, this.createForm.getRawValue())
      .subscribe({
        next: (created) => {
          const value = created[field.optionsSource!.valueField];
          if (
            typeof value !== 'string' &&
            typeof value !== 'number' &&
            typeof value !== 'boolean'
          ) {
            this.creatingOption.set(false);
            this.createOptionError.set('The created record did not return an identifier.');
            return;
          }
          const option: FormFieldOption = {
            value,
            label: String(created[field.optionsSource!.labelField] ?? ''),
          };
          this.dynamicOptions.update((current) => ({
            ...current,
            [field.name]: [...(current[field.name] ?? this.optionsFor(field)), option],
          }));
          for (const [targetField, responseField] of Object.entries(create.setFields ?? {})) {
            if (created[responseField] !== undefined) {
              this.form.get(targetField)?.setValue(created[responseField]);
            }
          }
          this.form.get(field.name)?.setValue(value);
          this.creatingOption.set(false);
          this.cancelOptionCreate();
        },
        error: (err: unknown) => {
          this.creatingOption.set(false);
          this.createOptionError.set(extractApiError(err, 'Could not create the selected option.'));
        },
      });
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
