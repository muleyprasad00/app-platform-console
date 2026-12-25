import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ApplicationItem, GitHubBranch } from '../../core/models/platform.model';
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
  private readonly appService = inject(ApplicationService);
  private readonly githubService = inject(GitHubService);

  protected readonly applications = signal<ApplicationItem[]>([]);
  protected readonly branches = signal<GitHubBranch[]>([]);
  protected readonly files = signal<string[]>([]);

  protected readonly selectedAppId = signal('');
  protected readonly selectedBranch = signal('');
  protected readonly selectedFile = signal('');
  protected readonly configText = signal('{}');
  protected readonly fileSha = signal<string | null>(null);
  protected readonly commitMessage = signal('');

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
      apps: this.appService.getApplications().pipe(
        catchError((err: unknown) => {
          this.errorMessage.set(extractApiError(err, 'Failed to load applications.'));
          return of<ApplicationItem[]>([]);
        }),
      ),
      branches: this.githubService.getBranches().pipe(
        catchError((err: unknown) => {
          this.errorMessage.set(extractApiError(err, 'Failed to load GitHub branches.'));
          return of<GitHubBranch[]>([]);
        }),
      ),
    }).subscribe(({ apps, branches }) => {
      this.applications.set(apps);
      this.branches.set(branches);
      this.loadingApps.set(false);
      this.loadingBranches.set(false);

      const appTarget =
        apps.find((a) => a.app_id === this.selectedAppId())?.app_id ??
        apps.find((a) => a.is_default)?.app_id ??
        apps[0]?.app_id ??
        '';
      this.selectedAppId.set(appTarget);

      const branchTarget =
        branches.find((b) => b.name === this.selectedBranch())?.name ??
        branches.find((b) => b.name === 'main')?.name ??
        branches[0]?.name ??
        '';
      this.selectedBranch.set(branchTarget);

      if (appTarget && branchTarget) {
        this.loadBranchConfig(appTarget, branchTarget);
      } else {
        this.clearEditor();
      }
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

  protected loadBranchConfig(appId: string, branch: string): void {
    this.loadingConfig.set(true);
    this.errorMessage.set('');
    this.validationError.set('');

    this.githubService.getConfigFiles(appId, branch).subscribe({
      next: (files) => {
        this.files.set(files);
        if (files.length === 0) {
          this.selectedFile.set('');
          this.clearEditor();
          this.loadingConfig.set(false);
          return;
        }

        const targetFile = files.includes(this.selectedFile()) ? this.selectedFile() : files[0];
        this.selectedFile.set(targetFile);
        this.loadFileContent(appId, targetFile, branch);
      },
      error: (err: unknown) => {
        this.files.set([]);
        this.selectedFile.set('');
        this.clearEditor();
        this.loadingConfig.set(false);
        this.errorMessage.set(
          extractApiError(err, `Failed to load configuration files for "${appId}" on "${branch}".`),
        );
      },
    });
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
    const filename = this.selectedFile();
    if (!appId || !branch || !filename || this.saving()) {
      return;
    }

    const parsed = this.validateJson(this.configText());
    if (parsed === null) {
      return;
    }

    const message = this.commitMessage().trim() || `Update ${filename} for ${appId}`;

    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.githubService
      .saveConfigFile(appId, filename, { branch, content: parsed, message })
      .subscribe({
        next: (res) => {
          this.configText.set(JSON.stringify(parsed, null, 2));
          this.commitMessage.set('');
          this.saving.set(false);
          const shaNote = res.commit_sha ? ` (${res.commit_sha.slice(0, 7)})` : '';
          this.successMessage.set(
            `Configuration ${res.operation} on branch "${res.branch}"${shaNote}.`,
          );
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(
            extractApiError(err, `Failed to save configuration to branch "${branch}".`),
          );
        },
      });
  }

  private loadFileContent(appId: string, filename: string, branch: string): void {
    this.loadingConfig.set(true);
    this.githubService.getConfigFile(appId, filename, branch).subscribe({
      next: (res) => {
        this.configText.set(JSON.stringify(res.content ?? {}, null, 2));
        this.fileSha.set(res.sha ?? null);
        this.loadingConfig.set(false);
      },
      error: (err: unknown) => {
        this.clearEditor();
        this.loadingConfig.set(false);
        this.errorMessage.set(
          extractApiError(err, `Failed to fetch "${filename}" from branch "${branch}".`),
        );
      },
    });
  }

  private clearEditor(): void {
    this.configText.set('{}');
    this.fileSha.set(null);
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
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax.';
      this.validationError.set(`Invalid JSON: ${msg}`);
      return null;
    }
  }
}
