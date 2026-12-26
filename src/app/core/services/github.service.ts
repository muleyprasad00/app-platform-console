import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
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
    return this.http.get<GitHubBranch[]>(`${this.baseUrl}/branches`);
  }

  createBranch(payload: GitHubBranchCreatePayload): Observable<GitHubBranch> {
    return this.http.post<GitHubBranch>(`${this.baseUrl}/branches`, payload);
  }

  getConfigApplications(branch?: string): Observable<string[]> {
    const params = branch ? new HttpParams().set('branch', branch) : new HttpParams();
    return this.http.get<string[]>(`${this.configBaseUrl}/applications`, { params });
  }

  getConfigFiles(application: string, branch?: string): Observable<string[]> {
    const params = branch ? new HttpParams().set('branch', branch) : new HttpParams();
    return this.http.get<string[]>(
      `${this.configBaseUrl}/applications/${encodeURIComponent(application)}/files`,
      { params },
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
      { params },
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
    );
  }

}
