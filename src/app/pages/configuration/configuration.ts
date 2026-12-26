import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, forkJoin } from 'rxjs';

import {
  ApplicationItem,
  GitHubBranch,
  GitHubRepository,
} from '../../core/models/platform.model';
import {
  AppConfigService,
  UI_CONFIG_FILENAME,
} from '../../core/services/app-config.service';
import { ApplicationService } from '../../core/services/application.service';
import { GitHubService } from '../../core/services/github.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';

@Component({
  selector: 'app-configuration',
  imports: [FormsModule, AlertMessage],
  templateUrl: './configuration.html',
  styleUrl: './configuration.scss',
})
export class Configuration implements OnInit {
  private readonly applicationService = inject(ApplicationService);
  private readonly githubService = inject(GitHubService);
  private readonly appConfigService = inject(AppConfigService);

  protected readonly applications = signal<ApplicationItem[]>([]);
  protected readonly branches = signal<GitHubBranch[]>([]);
  protected readonly defaultBranch = signal('');
  protected readonly selectedAppId = signal('');
  protected readonly selectedBranch = signal('');
  protected readonly files = signal<string[]>([]);
  protected readonly selectedFile = signal('');
  protected readonly configText = signal('{}');
  protected readonly fileSha = signal<string | null>(null);
  protected readonly fileExists = signal(false);
  protected readonly fileLoadReady = signal(false);

  protected readonly loadingApps = signal(false);
  protected readonly loadingBranches = signal(false);
  protected readonly loadingConfig = signal(false);
  protected readonly saving = signal(false);
  protected readonly validationError = signal('');
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.loadInitialData();
  }

  protected loadInitialData(): void {
    this.loadingApps.set(true);
    this.loadingBranches.set(true);
    this.errorMessage.set('');

    forkJoin({
      applications: this.applicationService.getApplications(),
      branches: this.githubService.getBranches(),
      repository: this.githubService.getRepository(),
    }).subscribe({
      next: ({ applications, branches, repository }) => {
        this.applications.set(applications);
        this.branches.set(branches);
        this.defaultBranch.set(repository.default_branch);
        this.loadingApps.set(false);
        this.loadingBranches.set(false);

        const selected =
          applications.find((application) => application.app_id === this.selectedAppId()) ??
          applications.find((application) => application.is_default) ??
          applications[0];
        const branch =
          branches.find((item) => item.name === this.selectedBranch())?.name ??
          branches.find((item) => item.name === repository.default_branch)?.name ??
          branches[0]?.name ??
          '';

        this.selectedAppId.set(selected?.app_id ?? '');
        this.selectedBranch.set(branch);
        if (selected && branch) {
          this.loadBranchConfig(selected.app_id, branch);
        } else {
          this.clearEditor();
        }
      },
      error: (err: unknown) => {
        this.loadingApps.set(false);
        this.loadingBranches.set(false);
        this.errorMessage.set(
          extractApiError(err, 'Failed to load applications and GitHub branches.'),
        );
      },
    });
  }

  protected onAppChange(appId: string): void {
    this.selectedAppId.set(appId);
    this.selectedFile.set('');
    this.successMessage.set('');
    this.errorMessage.set('');
    this.validationError.set('');
    const branch = this.selectedBranch();
    if (appId && branch) {
      this.loadBranchConfig(appId, branch);
    } else {
      this.clearEditor();
    }
  }

  protected onBranchChange(branch: string): void {
    this.selectedBranch.set(branch);
    this.selectedFile.set('');
    this.successMessage.set('');
    this.errorMessage.set('');
    this.validationError.set('');
    const appId = this.selectedAppId();
    if (appId && branch) {
      this.loadBranchConfig(appId, branch);
    } else {
      this.clearEditor();
    }
  }

  protected onFileChange(filename: string): void {
    this.selectedFile.set(filename);
    this.successMessage.set('');
    this.errorMessage.set('');
    this.validationError.set('');

    const appId = this.selectedAppId();
    const branch = this.selectedBranch();
    if (appId && branch && filename) {
      this.loadFileContent(appId, filename, branch);
    }
  }

  protected reloadConfig(): void {
    const appId = this.selectedAppId();
    const branch = this.selectedBranch();
    if (appId && branch) {
      this.loadBranchConfig(appId, branch);
    }
  }

  protected onConfigTextChange(value: string): void {
    this.configText.set(value);
    this.successMessage.set('');
    this.validateJson(value);
  }

  protected formatJson(): void {
    const parsed = this.validateJson(this.configText());
    if (parsed !== null) {
      this.configText.set(JSON.stringify(parsed, null, 2));
    }
  }

  protected saveConfig(): void {
    const appId = this.selectedAppId();
    const branch = this.selectedBranch();
    if (!appId || !branch || this.saving()) {
      return;
    }

    const parsed = this.validateJson(this.configText());
    if (parsed === null) {
      return;
    }

    try {
      this.appConfigService.validateConfig(appId, parsed);
    } catch (err) {
      this.validationError.set(
        err instanceof Error ? err.message : 'Application configuration is invalid.',
      );
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const filename = this.selectedFile() || UI_CONFIG_FILENAME;
    const saveRequest: Observable<{
      commit_sha?: string | null;
      operation?: 'created' | 'updated';
    }> =
      filename === UI_CONFIG_FILENAME
        ? this.applicationService.updateApplicationConfig(appId, parsed)
        : this.githubService.saveConfigFile(appId, filename, {
            branch,
            content: parsed,
            message: `Update ${filename} for ${appId} on ${branch}`,
          });

    saveRequest
      .subscribe({
        next: (response) => {
          if (filename === UI_CONFIG_FILENAME || branch === this.defaultBranch()) {
            this.appConfigService.cacheConfig(appId, parsed);
          }
          this.selectedFile.set(filename);
          if (!this.files().includes(filename)) {
            this.files.update((files) => [...files, filename].sort());
          }
          this.fileExists.set(true);
          this.fileSha.set(response.commit_sha ?? null);
          this.saving.set(false);
          this.successMessage.set(filename === UI_CONFIG_FILENAME
            ? `Configuration saved for "${appId}".`
            : `Configuration ${response.operation} in "${branch}".`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(
            extractApiError(err, `Failed to save configuration for "${appId}".`),
          );
        },
      });
  }

  private loadBranchConfig(appId: string, branch: string): void {
    this.loadingConfig.set(true);
    this.fileLoadReady.set(false);
    this.errorMessage.set('');
    this.validationError.set('');

    this.githubService
      .getConfigFiles(appId, branch)
      .subscribe({
        next: (files) => {
          this.files.set(files);
          const filename =
            files.find((file) => file === this.selectedFile()) ??
            files.find((file) => file === UI_CONFIG_FILENAME) ??
            files[0] ??
            '';
          this.selectedFile.set(filename);
          if (filename) {
            this.loadFileContent(appId, filename, branch);
          } else {
            this.clearEditor();
            this.fileLoadReady.set(true);
            this.loadingConfig.set(false);
            this.errorMessage.set(
              `No JSON configuration files were found for "${appId}" on "${branch}".`,
            );
          }
        },
        error: (err: unknown) => {
          this.files.set([]);
          this.selectedFile.set('');
          this.clearEditor();
          this.loadingConfig.set(false);
          this.errorMessage.set(
            extractApiError(
              err,
              `Failed to list configuration files for "${appId}" on "${branch}".`,
            ),
          );
        },
      });
  }

  private loadFileContent(appId: string, filename: string, branch: string): void {
    this.loadingConfig.set(true);
    this.fileLoadReady.set(false);
    this.githubService.getConfigFile(appId, filename, branch).subscribe({
      next: (response) => {
        this.configText.set(JSON.stringify(response.content, null, 2));
        this.fileSha.set(response.sha ?? null);
        this.fileExists.set(true);
        this.fileLoadReady.set(true);
        this.loadingConfig.set(false);
      },
      error: (err: unknown) => {
        this.clearEditor();
        this.loadingConfig.set(false);
        if (err instanceof HttpErrorResponse && err.status === 404) {
          this.errorMessage.set(
            `Configuration file "${filename}" was not found for "${appId}" on "${branch}".`,
          );
          return;
        }
        this.errorMessage.set(
          extractApiError(err, `Failed to load "${filename}" from "${branch}".`),
        );
      },
    });
  }

  private clearEditor(): void {
    this.configText.set('{}');
    this.fileSha.set(null);
    this.fileExists.set(false);
    this.fileLoadReady.set(false);
  }

  private validateJson(raw: string): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        this.validationError.set('Configuration must be a JSON object ({ ... }).');
        return null;
      }
      this.validationError.set('');
      return parsed as Record<string, unknown>;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid JSON syntax.';
      this.validationError.set(`Invalid JSON: ${message}`);
      return null;
    }
  }
}
