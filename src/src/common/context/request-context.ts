// libraries
import { AsyncLocalStorage } from 'node:async_hooks';

// constants
import { Locale } from '../constants/global/locale.constants';

export interface RequestContext {
  requestId: string;
  method: string;
  url: string;
  userId?: number;
  locale: Locale;
  startTime: [number, number];
}

const requestContextStorage = new AsyncLocalStorage<RequestContext>();

export const runWithRequestContext = <T>(context: RequestContext, callback: () => T): T =>
  requestContextStorage.run(context, callback);

export const getRequestContext = (): RequestContext | undefined => requestContextStorage.getStore();

// Called once the guard has authenticated the user, so every later log of the request carries it.
export const setRequestUser = (userId: number): void => {
  const context = requestContextStorage.getStore();
  if (context) context.userId = userId;
};
