import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { GLOBAL_LOADER_MESSAGE } from '../interceptors/loader-context';
import {
  ApplicationCreatePayload,
  ApplicationConfigResponse,
  ApplicationItem,
  ApplicationUpdatePayload,
} from '../models/platform.model';

@Injectable({
  providedIn: 'root',
})
export class ApplicationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/applications`;

  getApplications(): Observable<ApplicationItem[]> {
    return this.http.get<ApplicationItem[]>(this.baseUrl);
  }

  getApplicationConfig(appId: string): Observable<ApplicationConfigResponse> {
    return this.http.get<ApplicationConfigResponse>(
      `${this.baseUrl}/${encodeURIComponent(appId)}/config`,
      {
        context: new HttpContext().set(
          GLOBAL_LOADER_MESSAGE,
          'Loading configuration...',
        ),
      },
    );
  }

  updateApplicationConfig(
    appId: string,
    config: Record<string, unknown>,
    loadingMessage = 'Saving configuration...',
  ): Observable<ApplicationConfigResponse> {
    return this.http.put<ApplicationConfigResponse>(
      `${this.baseUrl}/${encodeURIComponent(appId)}/config`,
      { config },
      {
        context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, loadingMessage),
      },
    );
  }

  createApplication(payload: ApplicationCreatePayload): Observable<ApplicationItem> {
    return this.http.post<ApplicationItem>(this.baseUrl, payload);
  }

  updateApplication(
    appId: string,
    payload: ApplicationUpdatePayload,
  ): Observable<ApplicationItem> {
    return this.http.put<ApplicationItem>(`${this.baseUrl}/${encodeURIComponent(appId)}`, payload);
  }

  deleteApplication(appId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(appId)}`);
  }

}
