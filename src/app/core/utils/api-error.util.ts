import { HttpErrorResponse } from '@angular/common/http';

export function extractApiError(err: unknown, fallback: string): string {
  if (!(err instanceof HttpErrorResponse)) {
    return fallback;
  }

  if (err.status === 0) {
    return 'Cannot reach the backend API. Check that the server is running and this console origin is allowed by API CORS.';
  }

  const detail = err.error?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (first && typeof first.msg === 'string') {
      return first.msg;
    }
  }

  return fallback;
}
