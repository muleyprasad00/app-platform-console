import { Injectable, InjectionToken, inject, signal } from '@angular/core';

import { DEFAULT_GLOBAL_LOADER_MESSAGE } from '../interceptors/loader-context';

export const GLOBAL_LOADER_DISPLAY_DELAY = new InjectionToken<number>(
  'GLOBAL_LOADER_DISPLAY_DELAY',
  {
    providedIn: 'root',
    factory: () => 300,
  },
);

@Injectable({ providedIn: 'root' })
export class LoaderService {
  private readonly minimumVisibleDuration = 500;
  private readonly displayDelay = inject(GLOBAL_LOADER_DISPLAY_DELAY);
  private readonly activeRequests = new Map<number, string>();
  private readonly loadingSignal = signal(false);
  private readonly loadingMessageSignal = signal(DEFAULT_GLOBAL_LOADER_MESSAGE);
  private activeRequestCount = 0;
  private requestSequence = 0;
  private displayTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private visibleSince: number | null = null;

  readonly loading = this.loadingSignal.asReadonly();
  readonly loadingMessage = this.loadingMessageSignal.asReadonly();

  startRequest(message: string = DEFAULT_GLOBAL_LOADER_MESSAGE): number {
    const requestId = ++this.requestSequence;
    this.activeRequests.set(
      requestId,
      message.trim() ? message : DEFAULT_GLOBAL_LOADER_MESSAGE,
    );
    this.activeRequestCount += 1;
    this.updateLoadingMessage();

    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    if (this.activeRequestCount === 1 && !this.loading()) {
      this.displayTimer = setTimeout(() => {
        this.displayTimer = null;
        if (this.activeRequestCount > 0) {
          this.loadingSignal.set(true);
          this.visibleSince = Date.now();
        }
      }, this.displayDelay);
    }

    return requestId;
  }

  stopRequest(requestId: number): void {
    if (!this.activeRequests.delete(requestId)) {
      return;
    }

    if (this.activeRequestCount > 0) {
      this.activeRequestCount -= 1;
    }

    if (this.activeRequestCount === 0) {
      if (this.displayTimer !== null) {
        clearTimeout(this.displayTimer);
        this.displayTimer = null;
      }

      if (!this.loading()) {
        this.loadingMessageSignal.set(DEFAULT_GLOBAL_LOADER_MESSAGE);
        return;
      }

      const visibleDuration = this.visibleSince === null
        ? this.minimumVisibleDuration
        : Date.now() - this.visibleSince;
      const remainingVisibleDuration = Math.max(
        0,
        this.minimumVisibleDuration - visibleDuration,
      );

      this.hideTimer = setTimeout(() => {
        this.hideTimer = null;
        if (this.activeRequestCount === 0) {
          this.loadingSignal.set(false);
          this.loadingMessageSignal.set(DEFAULT_GLOBAL_LOADER_MESSAGE);
          this.visibleSince = null;
        }
      }, remainingVisibleDuration);
      return;
    }

    this.updateLoadingMessage();
  }

  private updateLoadingMessage(): void {
    const activeMessages = Array.from(this.activeRequests.values());
    this.loadingMessageSignal.set(
      activeMessages.at(-1) ?? DEFAULT_GLOBAL_LOADER_MESSAGE,
    );
  }
}
