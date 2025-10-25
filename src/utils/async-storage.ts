import { AsyncLocalStorage } from 'async_hooks';
import type { Request } from 'express';
import { Logger } from './logger';

interface AsyncStorage {
  logger: typeof Logger;
  requestId?: string;
  request?: Request;
}

export const asyncStorage = new AsyncLocalStorage<AsyncStorage>();
export const getAsyncStorage = asyncStorage.getStore.bind(
  asyncStorage,
) as () => ReturnType<typeof asyncStorage.getStore>;
