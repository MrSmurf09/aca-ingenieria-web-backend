// idempotency
import { redactBody } from './redact-body';

describe('redactBody', () => {
  it('sets the named fields to null and keeps the rest, without touching the original', () => {
    const body = { id: 1, temporaryPassword: 'secret' };

    expect(redactBody(body, ['temporaryPassword'])).toEqual({ id: 1, temporaryPassword: null });
    expect(body.temporaryPassword).toBe('secret');
  });

  it('ignores a field the body does not have and leaves non-objects as they are', () => {
    expect(redactBody({ id: 1 }, ['missing'])).toEqual({ id: 1 });
    expect(redactBody(true, ['x'])).toBe(true);
    expect(redactBody(null, ['x'])).toBeNull();
    expect(redactBody([1], ['x'])).toEqual([1]);
  });

  it('returns the body itself when there is nothing to redact', () => {
    const body = { id: 1 };

    expect(redactBody(body, [])).toBe(body);
  });
});
