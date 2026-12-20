import { accountTracker } from './throttle-tracker';

describe('accountTracker', () => {
  it('falls back to the IP when the route has no account identifier', () => {
    expect(accountTracker({ ip: '1.2.3.4' })).toBe('1.2.3.4');
  });

  it('combines IP and a hash of the email, ignoring case and spaces, without exposing the email', () => {
    const a = accountTracker({ ip: '1.2.3.4', body: { email: 'User@Example.com' } });
    const b = accountTracker({ ip: '1.2.3.4', body: { email: ' user@example.com ' } });
    expect(a).toBe(b);
    expect(a).not.toContain('user');
    expect(accountTracker({ ip: '5.6.7.8', body: { email: 'user@example.com' } })).not.toBe(a);
  });

  it('uses the credential-identifier header when there is no email', () => {
    const tracked = accountTracker({ ip: '1.2.3.4', headers: { 'credential-identifier': 'MQ==' } });
    expect(tracked).toMatch(/^1\.2\.3\.4:[0-9a-f]{16}$/);
  });

  it('uses a hash of the second-factor challenge token when there is no email, without exposing it', () => {
    const tracked = accountTracker({ ip: '1.2.3.4', body: { challengeToken: 'abc' } });

    expect(tracked).toMatch(/^1\.2\.3\.4:[0-9a-f]{16}$/);
    expect(tracked).not.toContain('abc');
    expect(accountTracker({ ip: '1.2.3.4', body: { challengeToken: 'xyz' } })).not.toBe(tracked);
  });

  it('prefers the email over the challenge token and the header', () => {
    const withEmail = accountTracker({ ip: '1.2.3.4', body: { email: 'a@b.co', challengeToken: 'x' } });

    expect(withEmail).toBe(accountTracker({ ip: '1.2.3.4', body: { email: 'a@b.co' } }));
  });
});
