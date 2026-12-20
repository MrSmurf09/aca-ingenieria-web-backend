// DI token of the store behind @Idempotent(): the interceptor lives in common/ and knows only this interface; the
// PostgreSQL implementation is repositories/idempotency-key (a Redis one can replace it without touching the interceptor).
export const IDEMPOTENCY_STORE = 'IDEMPOTENCY_STORE';

export interface IdempotencyEntry {
  userId: number;
  key: string;
  method: string;
  path: string;
  // SHA-256 of the body only. Credential headers are never part of it.
  requestHash: string;
}

export type IdempotencyBegin =
  { kind: 'new' } | { kind: 'replay'; status: number; body: unknown } | { kind: 'mismatch' } | { kind: 'in_progress' };

export interface IdempotencyStore {
  // Reserves the key, or says what became of it: replay a stored answer, refuse a different body, refuse a call
  // still running.
  begin(entry: IdempotencyEntry): Promise<IdempotencyBegin>;
  complete(userId: number, key: string, status: number, body: unknown): Promise<void>;
  // The handler failed: free the key so the client can retry with it.
  release(userId: number, key: string): Promise<void>;
  purgeExpired(): Promise<number>;
}
