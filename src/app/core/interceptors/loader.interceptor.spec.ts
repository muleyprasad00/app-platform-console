import {
  HttpClient,
  HttpContext,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GLOBAL_LOADER_MESSAGE, SKIP_GLOBAL_LOADER } from './loader-context';
import { loaderInterceptor } from './loader.interceptor';
import {
  GLOBAL_LOADER_DISPLAY_DELAY,
  LoaderService,
} from '../services/loader.service';

describe('loaderInterceptor', () => {
  let http: HttpClient;
  let httpTestingController: HttpTestingController;
  let loaderService: LoaderService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        { provide: GLOBAL_LOADER_DISPLAY_DELAY, useValue: 100 },
        provideHttpClient(withInterceptors([loaderInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
    loaderService = TestBed.inject(LoaderService);
  });

  afterEach(() => {
    httpTestingController.verify({ ignoreCancelled: true });
    vi.useRealTimers();
  });

  it('avoids showing the overlay for a request that finishes before the display delay', () => {
    http.get('/api/fast').subscribe();
    httpTestingController.expectOne('/api/fast').flush({});

    vi.advanceTimersByTime(100);

    expect(loaderService.loading()).toBe(false);
  });

  it('keeps the overlay visible until every concurrent request finishes', () => {
    http
      .get('/api/config', {
        context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Loading configuration...'),
      })
      .subscribe();
    http
      .get('/api/branches', {
        context: new HttpContext().set(GLOBAL_LOADER_MESSAGE, 'Fetching branches...'),
      })
      .subscribe();

    vi.advanceTimersByTime(100);
    expect(loaderService.loading()).toBe(true);
    expect(loaderService.loadingMessage()).toBe('Fetching branches...');

    httpTestingController.expectOne('/api/config').flush({});
    expect(loaderService.loading()).toBe(true);

    httpTestingController.expectOne('/api/branches').flush({});
    expect(loaderService.loading()).toBe(false);
    expect(loaderService.loadingMessage()).toBe('Loading...');
  });

  it('cleans up after an HTTP error and after request cancellation', () => {
    http.get('/api/error').subscribe({ error: () => undefined });
    vi.advanceTimersByTime(100);
    expect(loaderService.loading()).toBe(true);
    httpTestingController.expectOne('/api/error').error(new ProgressEvent('error'));
    expect(loaderService.loading()).toBe(false);

    const subscription = http.get('/api/cancel').subscribe();
    const cancelledRequest = httpTestingController.expectOne('/api/cancel');
    vi.advanceTimersByTime(100);
    subscription.unsubscribe();

    expect(cancelledRequest.cancelled).toBe(true);
    expect(loaderService.loading()).toBe(false);
  });

  it('does not track requests marked to skip the global loader', () => {
    http
      .get('/api/quiet', {
        context: new HttpContext().set(SKIP_GLOBAL_LOADER, true),
      })
      .subscribe();

    vi.advanceTimersByTime(100);

    expect(loaderService.loading()).toBe(false);
    httpTestingController.expectOne('/api/quiet').flush({});
    expect(loaderService.loading()).toBe(false);
  });
});
