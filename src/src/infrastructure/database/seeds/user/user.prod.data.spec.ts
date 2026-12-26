// seeders
import { buildFirstAdminSeed } from './user.prod.data';

describe('buildFirstAdminSeed', () => {
  it('creates nothing when no first administrator is configured', () => {
    expect(buildFirstAdminSeed({})).toEqual([]);
  });

  it('builds one administrator from the environment', () => {
    const seed = buildFirstAdminSeed({
      FIRST_ADMIN_EMAIL: '  Admin.Cloud@Example.com ',
      FIRST_ADMIN_PASSWORD: 'a-long-test-password',
      FIRST_ADMIN_NAME: 'Cloud Admin',
    });

    expect(seed).toEqual([
      {
        name: 'Cloud Admin',
        nickName: 'admin.cloud',
        email: 'admin.cloud@example.com',
        password: 'a-long-test-password',
        roleKey: 'admin',
      },
    ]);
  });

  it('uses a default name when none is given', () => {
    const [admin] = buildFirstAdminSeed({
      FIRST_ADMIN_EMAIL: 'owner@example.com',
      FIRST_ADMIN_PASSWORD: 'a-long-test-password',
    });

    expect(admin.name).toBe('Administrator');
  });

  it('rejects an email without a password and the other way round', () => {
    expect(() => buildFirstAdminSeed({ FIRST_ADMIN_EMAIL: 'owner@example.com' })).toThrow('set together');
    expect(() => buildFirstAdminSeed({ FIRST_ADMIN_PASSWORD: 'a-long-test-password' })).toThrow('set together');
  });

  it('rejects an invalid email', () => {
    expect(() =>
      buildFirstAdminSeed({ FIRST_ADMIN_EMAIL: 'not-an-email', FIRST_ADMIN_PASSWORD: 'a-long-test-password' })
    ).toThrow('valid email');
  });

  it('rejects a short password', () => {
    expect(() =>
      buildFirstAdminSeed({ FIRST_ADMIN_EMAIL: 'owner@example.com', FIRST_ADMIN_PASSWORD: 'short' })
    ).toThrow('at least 12');
  });
});
