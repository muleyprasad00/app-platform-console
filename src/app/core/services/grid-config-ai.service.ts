import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import type { GridConfigChatRequest } from '../models/grid-config-chat.model';

@Injectable({
  providedIn: 'root',
})
export class GridConfigAiService {
  private readonly http = inject(HttpClient);
  private readonly chatUrl = `${environment.apiUrl}/ai/grid-configurator/chat`;

  chat(request: GridConfigChatRequest): Observable<unknown> {
    return this.http.post<unknown>(this.chatUrl, request);
  }
}
