// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// testing
import {
  TEST_PASSWORD,
  createTestApp,
  insertOverride,
  insertUser,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as USER_ENDPOINTS from '../../repositories/user/constants/user.endpoints.json';
import * as AVATAR_ENDPOINTS from './constants/user-avatar.endpoints.json';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const meUrl = `/api/v1/${AVATAR_ENDPOINTS.CONTROLLER_PATH}/${AVATAR_ENDPOINTS.ME}`;
const userAvatarUrl = (userId: number) => `/api/v1/${AVATAR_ENDPOINTS.CONTROLLER_PATH}/${userId}`;
const profileUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.ME}`;
const listUsersUrl = `/api/v1/${USER_ENDPOINTS.CONTROLLER_PATH}/${USER_ENDPOINTS.LIST_USERS}`;

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (extra = 'a'): Buffer => Buffer.concat([PNG_HEAD, Buffer.from(extra.repeat(64))]);
const MB = 1024 * 1024;

interface FileRow {
  id: number;
  ownerId: number;
  deletedAt: Date | null;
  purpose: string;
  storageKey: string;
}

describe('User profile photo (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let ada: { id: number; token: string };
  let grace: { id: number; token: string };
  let adminToken: string;
  let viewerToken: string;

  const server = () => app.getHttpServer() as App;

  const tokenFor = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email });
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  const put = (token: string, content: Buffer, filename = 'me.png', contentType = 'image/png') =>
    request(server())
      .put(meUrl)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', content, { filename, contentType });

  const files = () =>
    dataSource.query<FileRow[]>(
      'SELECT "id", "ownerId", "deletedAt", "purpose", "storageKey" FROM "file" ORDER BY "id"'
    );
  const avatarOf = async (userId: number): Promise<number | null> =>
    (
      await dataSource.query<{ avatarFileId: number | null }[]>('SELECT "avatarFileId" FROM "users" WHERE "id" = $1', [
        userId,
      ])
    )[0].avatarFileId;

  beforeAll(async () => {
    ({ app, dataSource, resetRateLimits } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    await seedCatalog(dataSource);
    resetRateLimits();

    const adaUser = await insertUser(dataSource, { email: 'ada@example.com' });
    await setUserRole(dataSource, adaUser.id, 'member');
    ada = { id: adaUser.id, token: await tokenFor(adaUser.email) };
    const graceUser = await insertUser(dataSource, { email: 'grace@example.com' });
    await setUserRole(dataSource, graceUser.id, 'member');
    grace = { id: graceUser.id, token: await tokenFor(graceUser.email) };
    const adminUser = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, adminUser.id, 'admin');
    adminToken = await tokenFor(adminUser.email);
    // A member who can see the users list but not edit it.
    const viewer = await insertUser(dataSource, { email: 'viewer@example.com' });
    await setUserRole(dataSource, viewer.id, 'member');
    await insertOverride(dataSource, viewer.id, 'USERS_ADMINISTRATION.VIEW', 'grant');
    viewerToken = await tokenFor(viewer.email);
  });

  describe('PUT /user-avatar/me', () => {
    it('sets the photo as a file owned by the caller (AC1)', async () => {
      const response = await put(ada.token, png());

      expect(response.status).toBe(200);
      const [file] = await files();
      expect(response.body).toEqual({ avatarFileId: file.id });
      expect(file.ownerId).toBe(ada.id);
      expect(await avatarOf(ada.id)).toBe(file.id);
    });

    it('stores the photo with the avatar purpose under the avatar/ key prefix, never a client value (AC4, AC5)', async () => {
      await put(ada.token, png()).expect(200);

      const [file] = await files();
      expect(file.purpose).toBe('avatar');
      expect(file.storageKey).toMatch(/^avatar\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    });

    it('keeps the avatar purpose on the soft-deleted previous file and on the new one (AC8)', async () => {
      await put(ada.token, png('a')).expect(200);
      await put(ada.token, png('b')).expect(200);

      expect((await files()).map((file) => file.purpose)).toEqual(['avatar', 'avatar']);
    });

    it('replaces the photo and soft-deletes the previous file (AC2)', async () => {
      await put(ada.token, png('a')).expect(200);
      const second = await put(ada.token, png('b'));

      expect(second.status).toBe(200);
      const [first, current] = await files();
      expect(await avatarOf(ada.id)).toBe(current.id);
      expect(first.deletedAt).not.toBeNull();
      expect(current.deletedAt).toBeNull();
    });

    it('accepts a GIF and a WebP, and refuses a PDF (AC3)', async () => {
      const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(32)]);
      const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(32)]);
      const pdf = Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(32)]);

      await put(ada.token, gif, 'a.gif', 'image/gif').expect(200);
      await put(ada.token, webp, 'a.webp', 'image/webp').expect(200);
      const refused = await put(ada.token, pdf, 'a.pdf', 'application/pdf');

      expect(refused.status).toBe(415);
      expect((refused.body as { errorCode: string }).errorCode).toBe('FILE-002');
    });

    it('refuses a file above 5 MB with FILE-001 and keeps the current photo (AC3)', async () => {
      await put(ada.token, png()).expect(200);
      const before = await avatarOf(ada.id);

      const response = await put(ada.token, Buffer.concat([PNG_HEAD, Buffer.alloc(5 * MB)]));

      expect(response.status).toBe(413);
      expect((response.body as { errorCode: string }).errorCode).toBe('FILE-001');
      expect(await avatarOf(ada.id)).toBe(before);
      expect(await files()).toHaveLength(1);
    });

    it('refuses an executable renamed .png and a request with no file, storing nothing (AC3)', async () => {
      const exe = await put(ada.token, Buffer.from('MZ'.padEnd(64, 'x')));
      const empty = await request(server()).put(meUrl).set('Authorization', `Bearer ${ada.token}`).field('x', 'y');

      expect(exe.status).toBe(415);
      expect(empty.status).toBe(400);
      expect(await files()).toHaveLength(0);
      expect(await avatarOf(ada.id)).toBeNull();
    });

    it('removes the new object and keeps the old photo when the database update fails (AC9)', async () => {
      await put(ada.token, png('a')).expect(200);
      const before = await avatarOf(ada.id);
      // Enforced for new writes only (NOT VALID): the stored photo stays and the next change is refused.
      await dataSource.query(
        `ALTER TABLE "users" ADD CONSTRAINT "ck_avatar_frozen" CHECK ("avatarFileId" IS NULL OR "avatarFileId" < 0) NOT VALID`
      );
      try {
        const response = await put(ada.token, png('b'));
        expect(response.status).toBe(500);
      } finally {
        await dataSource.query('ALTER TABLE "users" DROP CONSTRAINT "ck_avatar_frozen"');
      }

      expect(await avatarOf(ada.id)).toBe(before);
      const rows = await files();
      expect(rows).toHaveLength(1);
      expect(rows[0].deletedAt).toBeNull();
    });

    it('needs a token (AC8)', async () => {
      await request(server())
        .put(meUrl)
        .attach('file', png(), { filename: 'a.png', contentType: 'image/png' })
        .expect(401);
    });
  });

  describe('DELETE /user-avatar/me', () => {
    it('clears the photo and soft-deletes the file; repeating it is fine (AC4)', async () => {
      await put(ada.token, png()).expect(200);

      const first = await request(server()).delete(meUrl).set('Authorization', `Bearer ${ada.token}`);
      const again = await request(server()).delete(meUrl).set('Authorization', `Bearer ${ada.token}`);

      expect(first.status).toBe(200);
      expect(first.body).toEqual({ avatarFileId: null });
      expect(again.status).toBe(200);
      expect(await avatarOf(ada.id)).toBeNull();
      expect((await files())[0].deletedAt).not.toBeNull();
    });
  });

  describe('GET /user-avatar/:userId', () => {
    const read = (token: string, userId: number) =>
      request(server())
        .get(userAvatarUrl(userId))
        .set('Authorization', `Bearer ${token}`)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });

    it('lets a user read their own photo with safe headers (AC5)', async () => {
      await put(ada.token, png()).expect(200);

      const response = await read(ada.token, ada.id);

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['cache-control']).toContain('private');
      expect(response.headers['etag']).toBeDefined();
      expect((response.body as Buffer).equals(png())).toBe(true);
    });

    it("lets USERS_ADMINISTRATION.VIEW read anyone's photo and refuses everybody else (AC5)", async () => {
      await put(ada.token, png()).expect(200);

      expect((await read(viewerToken, ada.id)).status).toBe(200);
      expect((await read(adminToken, ada.id)).status).toBe(200);
      expect((await read(grace.token, ada.id)).status).toBe(403);
    });

    it('answers 404 when the user has no photo or does not exist (AC5)', async () => {
      expect((await read(ada.token, ada.id)).status).toBe(404);
      expect((await read(adminToken, 9999)).status).toBe(404);
    });
  });

  describe('DELETE /user-avatar/:userId', () => {
    it('needs USERS_ADMINISTRATION.EDIT (AC6)', async () => {
      await put(ada.token, png()).expect(200);

      await request(server()).delete(userAvatarUrl(ada.id)).set('Authorization', `Bearer ${viewerToken}`).expect(403);
      await request(server()).delete(userAvatarUrl(ada.id)).set('Authorization', `Bearer ${grace.token}`).expect(403);
      expect(await avatarOf(ada.id)).not.toBeNull();

      const response = await request(server())
        .delete(userAvatarUrl(ada.id))
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ avatarFileId: null });
      expect(await avatarOf(ada.id)).toBeNull();
      expect((await files())[0].deletedAt).not.toBeNull();
    });
  });

  describe('profile responses (AC7)', () => {
    it('expose avatarFileId and no storage detail in me and in the users list', async () => {
      await put(ada.token, png()).expect(200);
      const id = await avatarOf(ada.id);

      const me = await request(server()).get(profileUrl).set('Authorization', `Bearer ${ada.token}`).expect(200);
      const list = await request(server()).get(listUsersUrl).set('Authorization', `Bearer ${adminToken}`).expect(200);

      expect((me.body as { avatarFileId: number }).avatarFileId).toBe(id);
      const items = (list.body as { items: { id: number; avatarFileId: number | null }[] }).items;
      expect(items.find((item) => item.id === ada.id)?.avatarFileId).toBe(id);
      expect(items.find((item) => item.id === grace.id)?.avatarFileId).toBeNull();
      for (const text of [JSON.stringify(me.body), JSON.stringify(list.body)]) {
        expect(text).not.toContain('storageKey');
        expect(text).not.toContain('checksum');
        expect(text).not.toContain('driver');
      }
    });
  });
});
