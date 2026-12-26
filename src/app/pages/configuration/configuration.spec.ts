import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AppConfigService } from '../../core/services/app-config.service';
import { ApplicationService } from '../../core/services/application.service';
import { GitHubService } from '../../core/services/github.service';
import { Configuration } from './configuration';

describe('Configuration', () => {
  const uiConfig = {
    application: { name: 'Platform' },
    layout: { type: 'sidebar' as const },
    defaultLandingPage: 'home',
    navigation: [
      {
        id: 'home',
        label: 'Home',
        route: 'home',
        pageType: 'content',
      },
    ],
  };

  function setup() {
    const applicationService = {
      getApplications: vi.fn(() =>
        of([
          {
            id: 1,
            app_id: 'platform',
            name: 'Platform',
            is_active: true,
            is_default: true,
          },
          {
            id: 2,
            app_id: 'construction',
            name: 'Construction',
            is_active: true,
            is_default: false,
          },
        ]),
      ),
      updateApplicationConfig: vi.fn((_appId, config) =>
        of({ application_id: 'platform', config, operation: 'updated' as const }),
      ),
    };
    const githubService = {
      getBranches: vi.fn(() => of([{ name: 'main' }, { name: 'feature/ui' }])),
      getRepository: vi.fn(() => of({ default_branch: 'main' })),
      getConfigFiles: vi.fn(() =>
        of(['config.json', 'navigation.json']),
      ),
      getConfigFile: vi.fn((application: string, filename: string, branch: string) =>
        of({
          application,
          filename,
          branch,
          content: uiConfig,
          sha: 'file-sha',
        }),
      ),
      saveConfigFile: vi.fn((_application, _filename, _payload) =>
        of({ operation: 'updated' as const, commit_sha: 'commit-sha' }),
      ),
    };
    const appConfigService = {
      validateConfig: vi.fn(),
      cacheConfig: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [Configuration],
      providers: [
        { provide: ApplicationService, useValue: applicationService },
        { provide: GitHubService, useValue: githubService },
        { provide: AppConfigService, useValue: appConfigService },
      ],
    });

    const fixture = TestBed.createComponent(Configuration);
    fixture.detectChanges();

    return { fixture, githubService, applicationService, appConfigService };
  }

  function selectValue(
    fixture: ComponentFixture<Configuration>,
    selector: string,
    value: string,
  ): void {
    const select = fixture.nativeElement.querySelector(
      selector,
    ) as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('loads the selected application file from the selected branch', () => {
    const { fixture, githubService } = setup();

    selectValue(fixture, '#config-app', 'construction');
    selectValue(fixture, '#config-branch', 'feature/ui');

    expect(githubService.getConfigFiles).toHaveBeenLastCalledWith(
      'construction',
      'feature/ui',
    );
    expect(githubService.getConfigFile).toHaveBeenLastCalledWith(
      'construction',
      'config.json',
      'feature/ui',
    );
  });

  it('saves the selected file to the selected branch', () => {
    const { fixture, githubService, appConfigService } = setup();

    selectValue(fixture, '#config-branch', 'feature/ui');
    selectValue(fixture, '#config-file', 'navigation.json');
    fixture.nativeElement
      .querySelector('.btn-primary')
      .dispatchEvent(new Event('click'));

    expect(githubService.saveConfigFile).toHaveBeenCalledWith(
      'platform',
      'navigation.json',
      expect.objectContaining({
        branch: 'feature/ui',
        content: uiConfig,
      }),
    );
    expect(appConfigService.cacheConfig).not.toHaveBeenCalled();
  });

  it('saves config.json through the application config endpoint', () => {
    const { fixture, githubService, applicationService, appConfigService } = setup();

    fixture.nativeElement
      .querySelector('.btn-primary')
      .dispatchEvent(new Event('click'));

    expect(applicationService.updateApplicationConfig).toHaveBeenCalledWith(
      'platform',
      uiConfig,
    );
    expect(githubService.saveConfigFile).not.toHaveBeenCalled();
    expect(appConfigService.cacheConfig).toHaveBeenCalledWith('platform', uiConfig);
  });
});
