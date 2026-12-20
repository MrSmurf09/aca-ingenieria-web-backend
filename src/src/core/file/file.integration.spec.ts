// libraries
import { randomUUID } from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

// services
import { FileService } from '../../repositories/file/file.service';

// testing
import { InMemoryFileStorage } from '../../testing/in-memory-file-storage';
import {
  TEST_PASSWORD,
  createTestApp,
  insertUser,
  resetDatabase,
  seedCatalog,
  setUserRole,
} from '../../testing/create-test-app';

// constant
import * as AUTH_ENDPOINTS from '../authentication/constants/authentication.endpoints.json';
import * as FILE_ENDPOINTS from '../../repositories/file/constants/file.endpoints.json';
import * as AVATAR_ENDPOINTS from '../user-avatar/constants/user-avatar.endpoints.json';
import * as FILE_PURPOSE from '../../common/constants/global/file-purposes.json';
import { FILE_STORAGE } from '../../common/constants/global/storage.constants';

const base64 = (value: string) => Buffer.from(value).toString('base64');
const authUrl = (route: string) => `/api/v1/${AUTH_ENDPOINTS.CONTROLLER_PATH}/${route}`;
const fileUrl = (route: string, id?: number) =>
  `/api/v1/${FILE_ENDPOINTS.CONTROLLER_PATH}/${route.replace(':id', String(id))}`;

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (extra = 'a'): Buffer => Buffer.concat([PNG_HEAD, Buffer.from(extra.repeat(64))]);

interface UploadedFile {
  id: number;
  name: string;
  mime: string;
  size: number;
}

describe('Files (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let resetRateLimits: () => void;
  let ownerToken: string;
  let ownerId: number;
  let otherToken: string;
  let adminToken: string;

  const server = () => app.getHttpServer() as App;

  const tokenFor = async (email: string): Promise<string> => {
    const response = await request(server())
      .post(authUrl(AUTH_ENDPOINTS.LOGIN))
      .set('credential-auth', base64(TEST_PASSWORD))
      .send({ email });
    expect(response.status).toBe(201);
    return (response.body as { token: string }).token;
  };

  const upload = (token: string, content: Buffer, filename = 'photo.png', contentType = 'image/png') =>
    request(server())
      .post(fileUrl(FILE_ENDPOINTS.UPLOAD))
      .set('Authorization', `Bearer ${token}`)
      .attach('file', content, { filename, contentType });

  const uploadOk = async (token = ownerToken): Promise<UploadedFile> => {
    const response = await upload(token, png());
    expect(response.status).toBe(201);
    return response.body as UploadedFile;
  };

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

    const owner = await insertUser(dataSource, { email: 'owner@example.com' });
    await setUserRole(dataSource, owner.id, 'member');
    ownerId = owner.id;
    const other = await insertUser(dataSource, { email: 'other@example.com' });
    await setUserRole(dataSource, other.id, 'member');
    const admin = await insertUser(dataSource, { email: 'admin@example.com' });
    await setUserRole(dataSource, admin.id, 'admin');
    ownerToken = await tokenFor(owner.email);
    otherToken = await tokenFor(other.email);
    adminToken = await tokenFor(admin.email);
  });

  describe('POST /file/upload', () => {
    it('stores an allowed PNG and answers its metadata, owned by the caller (AC1)', async () => {
      const response = await upload(ownerToken, png());

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.any(Number) as number,
        name: 'photo.png',
        mime: 'image/png',
        size: png().length,
      });
      const [row] = await dataSource.query<{ ownerId: number; driver: string; checksum: string; purpose: string }[]>(
        'SELECT "ownerId", "driver", "checksum", "purpose" FROM "file"'
      );
      expect(row).toMatchObject({ ownerId, driver: 's3', purpose: FILE_PURPOSE.GENERAL });
      expect(row.checksum).toHaveLength(64);
    });

    it('answers 413 FILE-001 above the size limit (AC2)', async () => {
      const response = await upload(ownerToken, Buffer.concat([PNG_HEAD, Buffer.alloc(10 * 1024 * 1024)]));

      expect(response.status).toBe(413);
      expect((response.body as { errorCode: string }).errorCode).toBe('FILE-001');
      expect(await dataSource.query('SELECT 1 FROM "file"')).toHaveLength(0);
    });

    it('answers 415 FILE-002 for an executable renamed .png: the bytes win over the name and the type (AC3)', async () => {
      const response = await upload(ownerToken, Buffer.from('MZ'.padEnd(64, 'x')), 'virus.png', 'image/png');

      expect(response.status).toBe(415);
      expect((response.body as { errorCode: string }).errorCode).toBe('FILE-002');
    });

    it('answers 400 FILE-004 when no file is sent', async () => {
      const response = await request(server())
        .post(fileUrl(FILE_ENDPOINTS.UPLOAD))
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('note', 'x');

      expect(response.status).toBe(400);
    });

    it('never uses the client file name as the storage key (AC4)', async () => {
      const response = await upload(ownerToken, png(), '../../etc/passwd.png');

      expect(response.status).toBe(201);
      const [row] = await dataSource.query<{ storageKey: string; originalName: string }[]>(
        'SELECT "storageKey", "originalName" FROM "file"'
      );
      expect(row.storageKey).toMatch(/^general\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
      expect(row.originalName).not.toContain('/');
      expect(row.originalName).not.toContain('..');
    });

    it('never lets the client choose the purpose: an extra "purpose" field is refused and nothing is stored (AC4)', async () => {
      const storedBefore = app.get<InMemoryFileStorage>(FILE_STORAGE).objects.size;
      const response = await request(server())
        .post(fileUrl(FILE_ENDPOINTS.UPLOAD))
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('purpose', FILE_PURPOSE.AVATAR)
        .attach('file', png(), { filename: 'a.png', contentType: 'image/png' });

      expect(response.status).toBe(400);
      expect(await dataSource.query('SELECT 1 FROM "file"')).toHaveLength(0);
      expect(app.get<InMemoryFileStorage>(FILE_STORAGE).objects.size).toBe(storedBefore);
    });

    it('answers 401 without a token', async () => {
      await request(server())
        .post(fileUrl(FILE_ENDPOINTS.UPLOAD))
        .attach('file', png(), { filename: 'a.png', contentType: 'image/png' })
        .expect(401);
    });

    it('replays the first answer for the same Idempotency-Key and file, and refuses a different file', async () => {
      const key = randomUUID();
      const send = (content: Buffer) =>
        request(server())
          .post(fileUrl(FILE_ENDPOINTS.UPLOAD))
          .set('Authorization', `Bearer ${ownerToken}`)
          .set('Idempotency-Key', key)
          .attach('file', content, { filename: 'a.png', contentType: 'image/png' });

      const first = await send(png('a'));
      const replay = await send(png('a'));
      const different = await send(png('b'));

      expect(first.status).toBe(201);
      expect(replay.body).toEqual(first.body);
      expect(different.status).toBe(422);
      expect(await dataSource.query('SELECT 1 FROM "file"')).toHaveLength(1);
    });
  });

  describe('FileService.store purpose (AC3)', () => {
    it('records the purpose the caller gives, under a key that starts with it', async () => {
      const stored = await app
        .get(FileService)
        .store({ ownerId, buffer: png(), originalName: 'a.png', purpose: FILE_PURPOSE.AVATAR });

      expect(stored.purpose).toBe(FILE_PURPOSE.AVATAR);
      expect(stored.storageKey).toMatch(/^avatar\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    });

    it('throws for a purpose outside the list and writes neither an object nor a row', async () => {
      const storage = app.get<InMemoryFileStorage>(FILE_STORAGE);
      const storedBefore = storage.objects.size;

      await expect(
        app.get(FileService).store({ ownerId, buffer: png(), originalName: 'a.png', purpose: 'documents' })
      ).rejects.toThrow(/purpose/i);

      expect(storage.objects.size).toBe(storedBefore);
      expect(await dataSource.query('SELECT 1 FROM "file"')).toHaveLength(0);
    });
  });

  describe('GET /file/:id and /file/:id/content', () => {
    it('lets the owner read the metadata and download the bytes (AC5)', async () => {
      const file = await uploadOk();

      const meta = await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, file.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      expect(meta.body).toMatchObject({
        id: file.id,
        name: 'photo.png',
        mime: 'image/png',
        url: `/api/v1/file/${file.id}/content`,
      });

      const content = await request(server())
        .get(fileUrl(FILE_ENDPOINTS.CONTENT, file.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(content.headers['content-type']).toContain('image/png');
      expect(content.headers['x-content-type-options']).toBe('nosniff');
      expect(content.headers['content-disposition']).toContain('attachment');
      expect((content.body as Buffer).equals(png())).toBe(true);
    });

    it('answers 403 to another user and 200 to an administrator (FILES_ADMINISTRATION.MANAGE)', async () => {
      const file = await uploadOk();

      await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, file.id))
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(403);
      await request(server())
        .get(fileUrl(FILE_ENDPOINTS.CONTENT, file.id))
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(403);
      await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, file.id))
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });

    it('answers 404 FILE-003 for a missing file', async () => {
      const response = await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, 9999))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);

      expect((response.body as { errorCode: string }).errorCode).toBe('FILE-003');
    });
  });

  describe('DELETE /file/:id', () => {
    it('soft-deletes for the owner and the file then answers 404 (AC6)', async () => {
      const file = await uploadOk();

      await request(server())
        .delete(fileUrl(FILE_ENDPOINTS.REMOVE, file.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, file.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
      const [row] = await dataSource.query<{ deletedAt: Date | null }[]>('SELECT "deletedAt" FROM "file"');
      expect(row.deletedAt).not.toBeNull();
    });

    it('refuses with 409 FILE-005 a file whose purpose another flow manages, for the owner and an administrator (AC9)', async () => {
      await request(server())
        .put(`/api/v1/${AVATAR_ENDPOINTS.CONTROLLER_PATH}/${AVATAR_ENDPOINTS.ME}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .attach('file', png(), { filename: 'me.png', contentType: 'image/png' })
        .expect(200);
      const [avatar] = await dataSource.query<{ id: number }[]>('SELECT "id" FROM "file"');

      for (const token of [ownerToken, adminToken]) {
        const response = await request(server())
          .delete(fileUrl(FILE_ENDPOINTS.REMOVE, avatar.id))
          .set('Authorization', `Bearer ${token}`);
        expect(response.status).toBe(409);
        expect((response.body as { errorCode: string }).errorCode).toBe('FILE-005');
      }

      const [row] = await dataSource.query<{ deletedAt: Date | null }[]>('SELECT "deletedAt" FROM "file"');
      expect(row.deletedAt).toBeNull();
      const [user] = await dataSource.query<{ avatarFileId: number | null }[]>(
        'SELECT "avatarFileId" FROM "users" WHERE "id" = $1',
        [ownerId]
      );
      expect(user.avatarFileId).toBe(avatar.id);
      await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, avatar.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });

    it('does not expose the purpose in the metadata answer', async () => {
      const file = await uploadOk();

      const meta = await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, file.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(meta.body).not.toHaveProperty('purpose');
    });

    it('answers 403 to another user and leaves the file alone', async () => {
      const file = await uploadOk();

      await request(server())
        .delete(fileUrl(FILE_ENDPOINTS.REMOVE, file.id))
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(403);

      await request(server())
        .get(fileUrl(FILE_ENDPOINTS.GET_FILE, file.id))
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });
});
