import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import type { GridApiDataSourceConfiguration } from '../models/app-config.model';

export interface DynamicGridResponse<T = Record<string, unknown>> {
  items: T[];
  total: number;
}

@Injectable({ providedIn: 'root' })
export class DynamicApiService {
  private readonly http = inject(HttpClient);

  fetchGridData<T = Record<string, unknown>>(
    api: GridApiDataSourceConfiguration,
    queryParams?: Record<string, string | number | boolean | null | undefined>,
  ): Observable<DynamicGridResponse<T>> {
    const url = this.resolveUrl(api.endpoint);
    let params = new HttpParams();

    if (queryParams) {
      for (const [key, value] of Object.entries(queryParams)) {
        if (value !== null && value !== undefined && value !== '') {
          params = params.set(key, String(value));
        }
      }
    }

    return this.http
      .get<unknown>(url, { params })
      .pipe(map((response) => this.mapResponse<T>(response, api)));
  }

  sendRequest<T = unknown>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    endpoint: string,
    body?: unknown,
  ): Observable<T> {
    const url = this.resolveUrl(endpoint);
    if (method === 'GET') {
      return this.http.get<T>(url);
    }
    return this.http.request<T>(method, url, { body });
  }

  private resolveUrl(endpoint: string): string {
    const trimmed = endpoint.trim();
    if (
      trimmed.includes('://') ||
      trimmed.startsWith('//') ||
      !trimmed.startsWith('/') ||
      trimmed.split('/').some((part) => part === '..')
    ) {
      throw new Error(`Invalid relative API endpoint: "${endpoint}".`);
    }
    const base = environment.apiUrl.replace(/\/+$/, '');
    return `${base}${trimmed}`;
  }

  private mapResponse<T>(
    response: unknown,
    api: GridApiDataSourceConfiguration,
  ): DynamicGridResponse<T> {
    if (Array.isArray(response)) {
      return { items: response as T[], total: response.length };
    }

    const itemsPath = api.responseMapping?.itemsPath;
    const totalPath = api.responseMapping?.totalPath;

    const rawItems = itemsPath ? this.readPath(response, itemsPath) : undefined;
    if (!Array.isArray(rawItems)) {
      throw new Error(`API response does not contain an array at path "${itemsPath ?? '(root)'}".`);
    }

    const rawTotal = totalPath ? this.readPath(response, totalPath) : rawItems.length;
    const total =
      typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : rawItems.length;

    return { items: rawItems as T[], total };
  }

  private readPath(source: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((current, key) => {
      if (current && typeof current === 'object' && !Array.isArray(current)) {
        return (current as Record<string, unknown>)[key];
      }
      return undefined;
    }, source);
  }
}
