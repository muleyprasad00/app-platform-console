import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ColDef } from 'ag-grid-community';

import type {
  GridDataRow,
  GridPageConfiguration,
  NavigationItem,
} from '../../core/models/app-config.model';
import type {
  GridConfigChatDisplayMessage,
  GridConfigChatResponse,
  GridConfigChatTurn,
} from '../../core/models/grid-config-chat.model';
import { AppConfigService, UI_CONFIG_FILENAME } from '../../core/services/app-config.service';
import { ApplicationService } from '../../core/services/application.service';
import { GitHubService } from '../../core/services/github.service';
import { GridConfigAiService } from '../../core/services/grid-config-ai.service';
import { GitHubBranch } from '../../core/models/platform.model';
import { DataGrid } from '../data-grid/data-grid';
import { getMockGridData } from '../data-grid/mock-grid-data';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-grid-config-studio',
  imports: [FormsModule, DataGrid, ConfirmDialog],
  templateUrl: './grid-config-studio.html',
  styleUrl: './grid-config-studio.scss',
})
export class GridConfigStudio implements OnInit {
  readonly page = input.required<NavigationItem>();
  readonly appId = input.required<string>();
  readonly originalGrid = input.required<GridPageConfiguration>();
  readonly closed = output<void>();
  readonly applied = output<GridPageConfiguration>();

  private readonly github = inject(GitHubService);
  private readonly appConfig = inject(AppConfigService);
  private readonly applicationService = inject(ApplicationService);
  private readonly gridConfigAi = inject(GridConfigAiService);

  readonly temporaryConfig = signal<GridPageConfiguration>({
    dataSource: '',
    columnDefs: [],
    options: {},
  });
  readonly originalConfig = signal<GridPageConfiguration>({
    dataSource: '',
    columnDefs: [],
    options: {},
  });
  readonly currentBranch = signal('Loading...');
  readonly showSaveDialog = signal(false);
  readonly confirmDiscard = signal(false);
  readonly saveMode = signal<'existing' | 'new' | null>(null);
  readonly newBranchCreated = signal(false);
  readonly showAddColumnModal = signal(false);
  readonly viewMode = signal<'configure' | 'preview' | 'ai'>('configure');
  readonly newColumnField = signal('');
  readonly newColumnHeader = signal('');
  readonly branches = signal<GitHubBranch[]>([]);
  readonly eligibleBranches = computed(() =>
    this.branches().filter((branch) => branch.name !== 'main'),
  );
  readonly targetBranch = signal('');
  readonly baseBranch = signal('');
  readonly newBranchName = signal('');
  readonly loadingBranches = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly chatInput = signal('');
  readonly chatLoading = signal(false);
  readonly chatError = signal('');
  readonly previewVersion = signal(0);
  readonly chatMessages = signal<GridConfigChatDisplayMessage[]>([]);
  readonly conversationHistory = signal<GridConfigChatTurn[]>([]);
  readonly dirty = computed(
    () => JSON.stringify(this.originalConfig()) !== JSON.stringify(this.temporaryConfig()),
  );
  readonly rowData = computed(() => getMockGridData(this.temporaryConfig().dataSource) ?? []);

  ngOnInit(): void {
    const original = this.cloneGrid(this.originalGrid());
    this.originalConfig.set(original);
    this.temporaryConfig.set(this.cloneGrid(original));
    this.github.getRepository().subscribe({
      next: (repository) =>
        this.currentBranch.set(
          repository.default_branch === 'main'
            ? 'main (no commit allowed)'
            : repository.default_branch,
        ),
      error: () => this.currentBranch.set('Unknown'),
    });
  }

  reset(): void {
    this.temporaryConfig.set(this.cloneGrid(this.originalConfig()));
    this.chatError.set('');
    this.successMessage.set('Preview reset to the original configuration.');
    this.previewVersion.update((version) => version + 1);
  }

  enterPreview(): void {
    this.viewMode.set('preview');
  }

  enterAiChat(): void {
    this.viewMode.set('ai');
    this.chatError.set('');
  }

  enterConfigure(): void {
    this.viewMode.set('configure');
  }

  back(): void {
    if (this.dirty()) {
      this.confirmDiscard.set(true);
      return;
    }
    this.closed.emit();
  }

  discardChanges(): void {
    this.confirmDiscard.set(false);
    this.closed.emit();
  }

  discardTemporaryChanges(): void {
    this.temporaryConfig.set(this.cloneGrid(this.originalConfig()));
    this.chatError.set('');
    this.successMessage.set('Changes discarded; preview restored.');
    this.previewVersion.update((version) => version + 1);
  }

  sendChatMessage(): void {
    const message = this.chatInput().trim();
    if (!message || this.chatLoading()) return;

    this.chatInput.set('');
    this.chatError.set('');
    this.successMessage.set('');
    this.chatLoading.set(true);
    this.chatMessages.update((items) => [...items, { role: 'user', content: message }]);

    this.gridConfigAi
      .chat({
        message,
        current_config: this.cloneGrid(this.temporaryConfig()),
        conversation_history: this.conversationHistory().slice(-40),
      })
      .subscribe({
        next: (result: unknown) => {
          try {
            if (!this.isChatResponse(result)) {
              throw new Error('The AI returned an invalid grid configuration response.');
            }
            const updatedConfig = this.mergeGridConfiguration(
              this.temporaryConfig(),
              result.updated_config,
            );
            this.temporaryConfig.set(updatedConfig);
            this.previewVersion.update((version) => version + 1);
            this.chatMessages.update((items) => [
              ...items,
              { role: 'assistant', content: result.message, changes: result.changes },
            ]);
            this.conversationHistory.update((history) => [
              ...history,
              { role: 'user', content: message },
              { role: 'assistant', content: result.message },
            ]);
          } catch (error) {
            this.chatError.set(
              error instanceof Error
                ? error.message
                : 'The AI response could not be validated. Your preview was not changed.',
            );
          } finally {
            this.chatLoading.set(false);
          }
        },
        error: (error) => {
          this.chatLoading.set(false);
          this.chatError.set(
            error?.error?.detail ??
              'The AI request failed. Your current preview has been preserved.',
          );
        },
      });
  }

  updateWorking(mutator: (value: GridPageConfiguration) => void): void {
    const next = this.cloneGrid(this.temporaryConfig());
    mutator(next);
    this.temporaryConfig.set(next);
  }

  openAddColumnModal(): void {
    this.newColumnField.set('');
    this.newColumnHeader.set('');
    this.showAddColumnModal.set(true);
  }

  closeAddColumnModal(): void {
    this.showAddColumnModal.set(false);
  }

  addColumn(): void {
    const field = this.newColumnField().trim();
    const headerName = this.newColumnHeader().trim() || field;
    if (!field) return;

    this.updateWorking((grid) => grid.columnDefs.push({ field, headerName }));
    this.showAddColumnModal.set(false);
  }

  removeColumn(index: number): void {
    this.updateWorking((grid) => grid.columnDefs.splice(index, 1));
  }

  updateColumn(index: number, key: string, value: unknown): void {
    this.updateWorking(
      (grid) => ((grid.columnDefs[index] as unknown as Record<string, unknown>)[key] = value),
    );
  }

  getColumnValue(column: ColDef<GridDataRow>, key: string): unknown {
    return (column as unknown as Record<string, unknown>)[key];
  }

  dragColumn(event: DragEvent, index: number): void {
    event.dataTransfer?.setData('text/plain', String(index));
  }

  dropColumn(event: DragEvent, targetIndex: number): void {
    event.preventDefault();
    const source = Number(event.dataTransfer?.getData('text/plain'));
    if (!Number.isInteger(source) || source === targetIndex) return;
    this.updateWorking((grid) => {
      const [column] = grid.columnDefs.splice(source, 1);
      grid.columnDefs.splice(targetIndex, 0, column);
    });
  }

  updateOption(key: string, value: unknown): void {
    this.updateWorking((grid) => {
      grid.options ??= {};
      (grid.options as unknown as Record<string, unknown>)[key] = value;
    });
  }

  getOption(key: string): unknown {
    return (this.temporaryConfig().options as unknown as Record<string, unknown> | undefined)?.[
      key
    ];
  }

  updateDefaultColDef(key: string, value: unknown): void {
    this.updateWorking((grid) => {
      grid.options ??= {};
      const options = grid.options as unknown as Record<string, unknown>;
      const defaults = (options['defaultColDef'] ?? {}) as Record<string, unknown>;
      defaults[key] = value;
      options['defaultColDef'] = defaults;
    });
  }

  getDefaultColDef(key: string): unknown {
    const options = this.temporaryConfig().options as unknown as
      Record<string, unknown> | undefined;
    return (options?.['defaultColDef'] as Record<string, unknown> | undefined)?.[key];
  }

  updateRowSelection(key: string, value: unknown): void {
    this.updateWorking((grid) => {
      grid.options ??= {};
      const options = grid.options as unknown as Record<string, unknown>;
      const selection = (options['rowSelection'] ?? {}) as Record<string, unknown>;
      selection[key] = value;
      options['rowSelection'] = selection;
    });
  }

  getRowSelection(key: string): unknown {
    const options = this.temporaryConfig().options as unknown as
      Record<string, unknown> | undefined;
    return (options?.['rowSelection'] as Record<string, unknown> | undefined)?.[key];
  }

  updateSidebar(key: string, value: unknown): void {
    this.updateWorking((grid) => {
      grid.options ??= {};
      const options = grid.options as unknown as Record<string, unknown>;
      if (key === 'enabled') {
        options['sideBar'] = value ? this.buildSideBar() : false;
        return;
      }
      const sidebar = (
        options['sideBar'] && typeof options['sideBar'] === 'object' ? options['sideBar'] : {}
      ) as Record<string, unknown>;
      sidebar[key] = value;
      options['sideBar'] = sidebar;
    });
  }

  getSidebarDefault(): unknown {
    const sideBar = this.getOption('sideBar');
    return typeof sideBar === 'object' && sideBar
      ? (sideBar as Record<string, unknown>)['defaultToolPanel']
      : undefined;
  }

  private buildSideBar(): Record<string, unknown> {
    return { toolPanels: ['columns', 'filters'], defaultToolPanel: 'columns' };
  }

  openSaveDialog(): void {
    this.errorMessage.set('');
    this.saveMode.set(null);
    this.newBranchCreated.set(false);
    this.targetBranch.set('');
    this.showSaveDialog.set(true);
    this.loadingBranches.set(true);
    this.github.getBranches().subscribe({
      next: (branches) => {
        this.branches.set(branches);
        const eligible = branches.filter((branch) => !this.isMainBranch(branch.name));
        this.targetBranch.set(eligible[0]?.name ?? '');
        this.baseBranch.set(
          branches.find((branch) => this.isMainBranch(branch.name))?.name ??
            eligible[0]?.name ??
            '',
        );
        this.loadingBranches.set(false);
      },
      error: (error) => {
        this.loadingBranches.set(false);
        this.errorMessage.set(error?.error?.detail ?? 'Could not load Git branches.');
      },
    });
  }

  selectSaveMode(mode: 'existing' | 'new' | null): void {
    this.saveMode.set(mode);
    this.errorMessage.set('');
    this.newBranchCreated.set(false);
    this.targetBranch.set(mode === 'existing' ? (this.eligibleBranches()[0]?.name ?? '') : '');
  }

  canCommit(): boolean {
    if (!this.dirty()) return false;
    if (this.saveMode() === 'existing') {
      return this.eligibleBranches().some((branch) => branch.name === this.targetBranch());
    }
    return (
      this.saveMode() === 'new' &&
      this.newBranchCreated() &&
      !this.isMainBranch(this.targetBranch()) &&
      this.eligibleBranches().some((branch) => branch.name === this.targetBranch())
    );
  }

  closeSaveDialog(): void {
    if (!this.saving()) this.showSaveDialog.set(false);
  }

  createBranch(): void {
    if (this.saving()) return;

    const name = this.newBranchName().trim();
    const base = this.baseBranch();
    if (!name || !base || !this.branches().some((branch) => branch.name === base)) {
      this.errorMessage.set('Enter a branch name and select a valid base branch.');
      return;
    }
    if (this.isMainBranch(name) || this.branches().some((branch) => branch.name === name)) {
      this.errorMessage.set('Enter a branch name that is not main or already in use.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.github.createBranch({ branch_name: name, source_branch: base }).subscribe({
      next: (branch) => {
        this.saving.set(false);
        if (this.isMainBranch(branch.name)) {
          this.errorMessage.set('Main cannot be selected as a target branch.');
          return;
        }
        this.branches.update((items) => [
          ...items.filter((item) => item.name !== branch.name),
          branch,
        ]);
        this.targetBranch.set(branch.name);
        this.newBranchCreated.set(true);
        this.newBranchName.set('');
      },
      error: (error) => {
        this.saving.set(false);
        this.errorMessage.set(error?.error?.detail ?? 'Could not create the branch.');
      },
    });
  }

  save(): void {
    if (this.saving()) return;

    const target = this.targetBranch();
    if (!this.canCommit() || !target || this.isMainBranch(target)) {
      this.errorMessage.set('Choose a save mode and valid non-main target branch before saving.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.github.getConfigFile(this.appId(), UI_CONFIG_FILENAME, target).subscribe({
      next: (file) => {
        let updatedContent: Record<string, unknown>;
        try {
          updatedContent = this.updateSelectedGrid(file.content);
        } catch (error) {
          this.saving.set(false);
          this.errorMessage.set(
            error instanceof Error ? error.message : 'The selected grid could not be updated.',
          );
          return;
        }

        this.applicationService
          .updateApplicationConfig(this.appId(), updatedContent, 'Applying grid configuration...')
          .subscribe({
            next: () => {
              this.applicationService.getApplicationConfig(this.appId()).subscribe({
                next: (savedResponse) => {
                  try {
                    const committedGrid = this.getSelectedGrid(savedResponse.config);
                    this.appConfig.cacheConfig(this.appId(), savedResponse.config);
                    this.originalConfig.set(this.cloneGrid(committedGrid));
                    this.temporaryConfig.set(this.cloneGrid(committedGrid));
                    this.saving.set(false);
                    this.successMessage.set('Configuration saved and applied.');
                    this.applied.emit(this.cloneGrid(committedGrid));
                    this.showSaveDialog.set(false);
                    window.location.reload();
                  } catch (error) {
                    this.saving.set(false);
                    this.errorMessage.set(
                      error instanceof Error
                        ? `The commit succeeded, but ${error.message}`
                        : 'The commit succeeded, but the committed grid configuration could not be loaded.',
                    );
                  }
                },
                error: (error) => {
                  this.saving.set(false);
                  this.errorMessage.set(
                    error?.error?.detail ??
                      'Configuration was saved, but the saved application config could not be reloaded.',
                  );
                },
              });
            },
            error: (error) => {
              this.saving.set(false);
              this.errorMessage.set(
                error?.error?.detail ??
                  'The configuration could not be saved. Your changes are preserved.',
              );
            },
          });
      },
      error: (error) => {
        this.saving.set(false);
        this.errorMessage.set(
          error?.error?.detail ?? `Could not load the latest configuration from "${target}".`,
        );
      },
    });
  }

  private updateSelectedGrid(content: Record<string, unknown>): Record<string, unknown> {
    const updated = JSON.parse(JSON.stringify(content)) as Record<string, unknown>;
    const matches = this.findNavigationMatches(updated['navigation']);
    if (matches.length !== 1) {
      throw new Error(
        `Expected one navigation item with id "${this.page().id}" in the latest branch configuration.`,
      );
    }

    const navigationItem = matches[0];
    if (navigationItem['pageType'] !== 'grid') {
      throw new Error(`Navigation item "${this.page().id}" is not configured as a grid.`);
    }

    navigationItem['grid'] = this.cloneGrid(this.temporaryConfig());
    return updated;
  }

  private getSelectedGrid(content: Record<string, unknown>): GridPageConfiguration {
    const matches = this.findNavigationMatches(content['navigation']);
    const grid = matches.length === 1 ? matches[0]['grid'] : undefined;
    if (
      matches.length !== 1 ||
      matches[0]['pageType'] !== 'grid' ||
      !grid ||
      typeof grid !== 'object' ||
      Array.isArray(grid)
    ) {
      throw new Error(`the committed grid "${this.page().id}" could not be found.`);
    }
    return grid as GridPageConfiguration;
  }

  private findNavigationMatches(navigation: unknown): Record<string, unknown>[] {
    if (!Array.isArray(navigation)) return [];
    const matches: Record<string, unknown>[] = [];
    for (const candidate of navigation) {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
      const item = candidate as Record<string, unknown>;
      if (item['id'] === this.page().id) matches.push(item);
      matches.push(...this.findNavigationMatches(item['children']));
    }
    return matches;
  }

  private isMainBranch(branch: string): boolean {
    return branch.trim().toLowerCase() === 'main';
  }

  private isChatResponse(response: unknown): response is GridConfigChatResponse {
    if (!this.isRecord(response)) return false;
    return (
      typeof response['message'] === 'string' &&
      response['message'].trim().length > 0 &&
      this.isValidGridConfig(response['updated_config']) &&
      Array.isArray(response['changes']) &&
      response['changes'].every((change) => typeof change === 'string')
    );
  }

  private isValidGridConfig(config: unknown): config is GridPageConfiguration {
    if (
      !this.isRecord(config) ||
      typeof config['dataSource'] !== 'string' ||
      !Array.isArray(config['columnDefs']) ||
      !config['columnDefs'].every((column) => this.isRecord(column)) ||
      ('options' in config && config['options'] !== undefined && !this.isRecord(config['options']))
    ) {
      return false;
    }
    return this.isJsonValue(config);
  }

  private isJsonValue(value: unknown): boolean {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.every((item) => this.isJsonValue(item));
    if (this.isRecord(value)) {
      return Object.values(value).every((item) => this.isJsonValue(item));
    }
    return false;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private mergeGridConfiguration(
    current: GridPageConfiguration,
    updated: GridPageConfiguration,
  ): GridPageConfiguration {
    const merged = this.mergeRecords(current, updated);
    if (!this.isRecord(merged)) {
      throw new Error('The merged grid configuration is invalid. Your preview was not changed.');
    }

    merged['columnDefs'] = updated.columnDefs.map((column) => {
      const existing =
        typeof column.field === 'string'
          ? current.columnDefs.find((candidate) => candidate.field === column.field)
          : undefined;
      return this.mergeRecords(existing ?? {}, column);
    });

    if (!this.isValidGridConfig(merged)) {
      throw new Error('The merged grid configuration is invalid. Your preview was not changed.');
    }
    return merged;
  }

  private mergeRecords(current: unknown, updated: unknown): unknown {
    if (!this.isRecord(current) || !this.isRecord(updated)) return updated;
    const merged: Record<string, unknown> = { ...current };
    for (const [key, value] of Object.entries(updated)) {
      merged[key] =
        this.isRecord(current[key]) && this.isRecord(value)
          ? this.mergeRecords(current[key], value)
          : value;
    }
    return merged;
  }

  private cloneGrid(grid: GridPageConfiguration): GridPageConfiguration {
    return JSON.parse(JSON.stringify(grid)) as GridPageConfiguration;
  }
}
