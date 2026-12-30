import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, of, shareReplay, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthUser, LoginRequest, TokenResponse } from '../models/auth.model';
import { AppConfigService } from './app-config.service';

const TOKEN_KEY = 'app_platform_token';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly appConfigService = inject(AppConfigService);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  private readonly tokenSignal = signal<string | null>(this.readStoredToken());
  private currentUserRequest: Observable<AuthUser> | null = null;
  readonly currentUser = signal<AuthUser | null>(null);
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal()));
  readonly isAdmin = computed(() =>
    ['admin', 'super_admin'].includes(this.currentUser()?.role ?? ''),
  );
  readonly isSuperAdmin = computed(() => this.currentUser()?.role === 'super_admin');

  getToken(): string | null {
    return this.tokenSignal();
  }

  login(credentials: LoginRequest): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/login`, credentials).pipe(
      tap((res) => {
        localStorage.setItem(TOKEN_KEY, res.access_token);
        this.tokenSignal.set(res.access_token);
      }),
    );
  }

  loadCurrentUser(): Observable<AuthUser> {
    const cachedUser = this.currentUser();
    if (cachedUser) {
      return of(cachedUser);
    }
    if (this.currentUserRequest) {
      return this.currentUserRequest;
    }

    let request$: Observable<AuthUser>;
    request$ = this.http.get<AuthUser>(`${this.baseUrl}/me`).pipe(
      tap((user) => this.currentUser.set(user)),
      finalize(() => {
        if (this.currentUserRequest === request$) {
          this.currentUserRequest = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.currentUserRequest = request$;
    return request$;
  }

  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.tokenSignal.set(null);
    this.currentUser.set(null);
    this.currentUserRequest = null;
    this.appConfigService.resetConfig();
  }

  logout(): void {
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }
}
