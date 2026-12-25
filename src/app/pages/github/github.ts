import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';

import {
  GitHubBranch,
  GitHubConfigFileResponse,
  GitHubConfigWriteResponse,
  GitHubRepository,
} from '../../core/models/platform.model';
import { GitHubService } from '../../core/services/github.service';
import { extractApiError } from '../../core/utils/api-error.util';
import { AlertMessage } from '../../shared/alert-message/alert-message';

@Component({
  selector: 'app-github',
  imports: [FormsModule, ReactiveFormsModule, AlertMessage],
  templateUrl: './github.html',
  styleUrl: './github.scss',
})
export class GitHub implements OnInit {
  private readonly githubService = inject(GitHubService);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly creatingBranch = signal(false);
  protected readonly repository = signal<GitHubRepository | null>(null);
  protected readonly branches = signal<GitHubBranch[]>([]);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  // File browser state
  protected readonly selectedBranch = signal('');
  protected readonly folders = signal<string[]>([]);
  protected readonly selectedFolder = signal('');
  protected readonly files = signal<string[]>([]);
  protected readonly selectedFile = signal('');
  protected readonly fileData = signal<GitHubConfigFileResponse | null>(null);
  protected readonly loadingFolders = signal(false);
  protected readonly loadingFiles = signal(false);
  protected readonly loadingFileContent = signal(false);

  // File editor state
  protected readonly editorText = signal('');
  protected readonly commitMessage = signal('');
  protected readonly jsonError = signal('');
  protected readonly savingFile = signal(false);
  protected readonly saveResult = signal<GitHubConfigWriteResponse | null>(null);

  protected readonly branchForm = this.fb.nonNullable.group({
    branch_name: ['', [Validators.required]],
    source_branch: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.loadRepositoryData();
  }

  protected loadRepositoryData(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    forkJoin({
      repository: this.githubService.getRepository(),
      branches: this.githubService.getBranches(),
    }).subscribe({
      next: ({ repository, branches }) => {
        this.repository.set(repository);
        this.branches.set(branches);

        const currentSource = this.branchForm.controls.source_branch.value;
        const hasCurrent = branches.some((b) => b.name === currentSource);
        if (!hasCurrent) {
          const defaultSource =
            branches.find((b) => b.name === repository.default_branch)?.name ??
            branches[0]?.name ??
            '';
          this.branchForm.controls.source_branch.setValue(defaultSource);
        }

        const currentBrowseBranch = this.selectedBranch();
        const browseBranchValid = branches.some((b) => b.name === currentBrowseBranch);
        if (!browseBranchValid) {
          const defaultBrowse =
            branches.find((b) => b.name === repository.default_branch)?.name ??
            branches[0]?.name ??
            '';
          if (defaultBrowse) {
            this.onSelectBranch(defaultBrowse);
          }
        }

        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.errorMessage.set(
          extractApiError(err, 'Failed to load GitHub repository information.'),
        );
        this.loading.set(false);
      },
    });
  }

  protected onCreateBranch(): void {
    if (this.branchForm.invalid || this.creatingBranch()) {
      this.branchForm.markAllAsTouched();
      return;
    }

    const branchName = this.branchForm.controls.branch_name.value.trim();
    const sourceBranch = this.branchForm.controls.source_branch.value.trim();
    if (!branchName || !sourceBranch) {
      this.branchForm.markAllAsTouched();
      return;
    }

    this.creatingBranch.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.githubService
      .createBranch({
        branch_name: branchName,
        source_branch: sourceBranch,
      })
      .subscribe({
        next: (created) => {
          this.branches.update((list) => [...list, created]);
          this.branchForm.controls.branch_name.reset('');
          this.successMessage.set(`Branch "${created.name}" created from "${sourceBranch}".`);
          this.creatingBranch.set(false);
        },
        error: (err: unknown) => {
          this.errorMessage.set(extractApiError(err, 'Failed to create branch.'));
          this.creatingBranch.set(false);
        },
      });
  }

  protected onSelectBranch(branch: string): void {
    this.selectedBranch.set(branch);
    this.selectedFolder.set('');
    this.files.set([]);
    this.selectedFile.set('');
    this.resetEditor();
    this.errorMessage.set('');

    if (!branch) {
      this.folders.set([]);
      return;
    }

    this.loadingFolders.set(true);
    this.githubService.getConfigApplications(branch).subscribe({
      next: (folders) => {
        this.folders.set(folders);
        this.loadingFolders.set(false);
      },
      error: (err: unknown) => {
        this.folders.set([]);
        this.errorMessage.set(
          extractApiError(err, 'Failed to list application folders for this branch.'),
        );
        this.loadingFolders.set(false);
      },
    });
  }

  protected onSelectFolder(folder: string): void {
    const branch = this.selectedBranch();
    if (!branch || !folder) {
      return;
    }

    this.selectedFolder.set(folder);
    this.selectedFile.set('');
    this.resetEditor();
    this.errorMessage.set('');
    this.loadingFiles.set(true);

    this.githubService.getConfigFiles(folder, branch).subscribe({
      next: (files) => {
        this.files.set(files);
        this.loadingFiles.set(false);
      },
      error: (err: unknown) => {
        this.files.set([]);
        this.errorMessage.set(
          extractApiError(err, `Failed to list JSON files in "${folder}".`),
        );
        this.loadingFiles.set(false);
      },
    });
  }

  protected onSelectFile(filename: string): void {
    const branch = this.selectedBranch();
    const folder = this.selectedFolder();
    if (!branch || !folder || !filename) {
      return;
    }

    this.selectedFile.set(filename);
    this.resetEditor();
    this.errorMessage.set('');
    this.loadingFileContent.set(true);

    this.githubService.getConfigFile(folder, filename, branch).subscribe({
      next: (data) => {
        this.fileData.set(data);
        this.editorText.set(JSON.stringify(data.content ?? {}, null, 2));
        this.loadingFileContent.set(false);
      },
      error: (err: unknown) => {
        this.errorMessage.set(
          extractApiError(err, `Failed to read "${filename}".`),
        );
        this.loadingFileContent.set(false);
      },
    });
  }

  protected onEditorTextChange(value: string): void {
    this.editorText.set(value);
    this.saveResult.set(null);
    this.validateJson(value);
  }

  protected formatJson(): void {
    const parsed = this.validateJson(this.editorText());
    if (parsed !== null) {
      this.editorText.set(JSON.stringify(parsed, null, 2));
    }
  }

  protected saveConfigFile(): void {
    const data = this.fileData();
    const branch = this.selectedBranch();
    const message = this.commitMessage().trim();
    if (!data || !branch || this.savingFile()) {
      return;
    }

    const parsed = this.validateJson(this.editorText());
    if (parsed === null) {
      return;
    }

    if (!message) {
      this.errorMessage.set('Commit message is required.');
      return;
    }

    this.savingFile.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.saveResult.set(null);

    this.githubService
      .saveConfigFile(data.application, data.filename, {
        branch,
        content: parsed,
        message,
      })
      .subscribe({
        next: (res) => {
          this.saveResult.set(res);
          this.fileData.set({ ...data, content: parsed });
          this.commitMessage.set('');
          this.savingFile.set(false);
          this.successMessage.set(
            `File "${res.filename}" ${res.operation} on branch "${res.branch}".`,
          );
        },
        error: (err: unknown) => {
          this.errorMessage.set(
            extractApiError(err, `Failed to save "${data.filename}".`),
          );
          this.savingFile.set(false);
        },
      });
  }

  private resetEditor(): void {
    this.fileData.set(null);
    this.editorText.set('');
    this.commitMessage.set('');
    this.jsonError.set('');
    this.saveResult.set(null);
  }

  private validateJson(raw: string): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        this.jsonError.set('Configuration must be a JSON object ({ ... }).');
        return null;
      }
      this.jsonError.set('');
      return parsed as Record<string, unknown>;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax.';
      this.jsonError.set(`Invalid JSON: ${msg}`);
      return null;
    }
  }
}
