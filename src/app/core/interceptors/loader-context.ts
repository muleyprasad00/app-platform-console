import { HttpContextToken } from '@angular/common/http';

export const DEFAULT_GLOBAL_LOADER_MESSAGE = 'Loading...';

export const SKIP_GLOBAL_LOADER = new HttpContextToken<boolean>(() => false);

export const GLOBAL_LOADER_MESSAGE = new HttpContextToken<string>(
  () => DEFAULT_GLOBAL_LOADER_MESSAGE,
);
