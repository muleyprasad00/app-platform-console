import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { GLOBAL_LOADER_MESSAGE } from '../interceptors/loader-context';
import {
  GitHubBranch,
  GitHubBranchCreatePayload,
  GitHubConfigFileResponse,
  GitHubConfigWritePayload,
  GitHubConfigWriteResponse,
  GitHubRepository,
} from '../models/platform.model';

@Injectable({
  providedIn: 'root',
})
export class GitHubService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/api/github`;
  private readonly configBaseUrl = `${environment.apiUrl}/api/configurations`;

  getRepository(): Observable<GitHubRepository> {
    return this.http.get<GitHubRepository>(`${this.baseUrl}/repository`);
  }

  getBranches(): Observable<GitHubBranch[]> {
    return this.http.get<GitHubBranch[]>(`${this.baseUrl}/branches`, {
      context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Fetching branches...'),
    });
  }

  createBranch(payload: GitHubBranchCreatePayload): Observable<GitHubBranch> {
    return this.http.post<GitHubBranch>(`${this.baseUrl}/branches`, payload, {
      context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Creating branch...'),
    });
  }

  getConfigApplications(branch?: string): Observable<string[]> {
    const params = branch ? new HttpParams().set('branch', branch) : new HttpParams();
    return this.http.get<string[]>(`${this.configBaseUrl}/applications`, {
      params,
      context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Loading configuration...'),
    });
  }

  getConfigFiles(application: string, branch?: string): Observable<string[]> {
    const params = branch ? new HttpParams().set('branch', branch) : new HttpParams();
    return this.http.get<string[]>(
      `${this.configBaseUrl}/applications/${encodeURIComponent(application)}/files`,
      {
        params,
        context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Loading configuration...'),
      },
    );
  }

  getConfigFile(
    application: string,
    filename: string,
    branch?: string,
  ): Observable<GitHubConfigFileResponse> {
    const params = branch ? new HttpParams().set('branch', branch) : new HttpParams();
    return this.http.get<GitHubConfigFileResponse>(
      `${this.configBaseUrl}/applications/${encodeURIComponent(application)}/files/${encodeURIComponent(filename)}`,
      {
        params,
        context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Loading configuration...'),
      },
    );
  }

  saveConfigFile(
    application: string,
    filename: string,
    payload: GitHubConfigWritePayload,
  ): Observable<GitHubConfigWriteResponse> {
    return this.http.put<GitHubConfigWriteResponse>(
      `${this.configBaseUrl}/applications/${encodeURIComponent(application)}/files/${encodeURIComponent(filename)}`,
      payload,
      {
        context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Saving configuration...'),
      },
    );
  }

}
