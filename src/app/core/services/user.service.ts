import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  ApplicationItem,
  UserCreatePayload,
  UserItem,
  UserUpdatePayload,
} from '../models/platform.model';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/users`;

  getUsers(): Observable<UserItem[]> {
    return this.http.get<UserItem[]>(this.baseUrl);
  }

  getUserApplications(userId: number): Observable<ApplicationItem[]> {
    return this.http.get<ApplicationItem[]>(`${this.baseUrl}/${userId}/applications`);
  }

  createUser(payload: UserCreatePayload): Observable<UserItem> {
    return this.http.post<UserItem>(this.baseUrl, payload);
  }

  updateUser(id: number, payload: UserUpdatePayload): Observable<UserItem> {
    return this.http.put<UserItem>(`${this.baseUrl}/${id}`, payload);
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
