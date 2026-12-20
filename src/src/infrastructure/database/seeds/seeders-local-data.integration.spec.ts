// libraries
import { DataSource } from 'typeorm';

// testing
import { createTestDataSource, resetDatabase } from '../../../testing/create-test-app';

// seeders
import { runCatalogSeed } from './catalog/catalog-seed.runner';
import { runUserSeed } from './user/user-seed.runner';
import { userLocalSeed } from './user/user.local.data';

const ADMIN_EMAILS = ['admin.uno@example.com', 'admin.dos@example.com'];
const MEMBER_EMAILS = ['member.uno@example.com', 'member.dos@example.com', 'member.tres@example.com'];

interface EmailRole {
  email: string;
  key: string;
}

describe('Local seed data (integration)', () => {
  let dataSource: DataSource;

  const readEmailRoles = async (): Promise<Map<string, string>> => {
    const rows = await dataSource.query<EmailRole[]>(
      'SELECT u."email", r."key" FROM "users" u JOIN "role" r ON r."id" = u."roleId"'
    );
    return new Map(rows.map((row) => [row.email, row.key]));
  };

  beforeAll(async () => {
    dataSource = await createTestDataSource();
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runCatalogSeed(dataSource);
    await runUserSeed(dataSource, userLocalSeed, 'local');
  });

  it('gives the two administrators the admin role', async () => {
    const roleByEmail = await readEmailRoles();

    for (const email of ADMIN_EMAILS) {
      expect(roleByEmail.get(email)).toBe('admin');
    }
  });

  it('gives the other seeded team users the member role', async () => {
    const roleByEmail = await readEmailRoles();

    for (const email of MEMBER_EMAILS) {
      expect(roleByEmail.get(email)).toBe('member');
    }
  });

  it('stores every local seed user with the role declared in its data', async () => {
    const roleByEmail = await readEmailRoles();

    expect(roleByEmail.size).toBe(userLocalSeed.length);
    for (const item of userLocalSeed) {
      expect(roleByEmail.get(item.email)).toBe(item.roleKey);
    }
  });

  it('is idempotent: running the catalog and user seeds again keeps the same pairs', async () => {
    const before = await readEmailRoles();

    await runCatalogSeed(dataSource);
    await runUserSeed(dataSource, userLocalSeed, 'local');

    expect(await readEmailRoles()).toEqual(before);
  });
});
