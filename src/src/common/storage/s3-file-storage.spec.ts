// libraries
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';

// storage
import { S3FileStorage } from './s3-file-storage';

describe('S3FileStorage', () => {
  let send: ReturnType<typeof vi.fn>;
  let storage: S3FileStorage;

  beforeEach(() => {
    send = vi.fn().mockResolvedValue({});
    storage = new S3FileStorage({ send } as unknown as S3Client, 'files-bucket');
  });

  it('puts the object under its key with the detected type', async () => {
    await storage.put('2026/10/a.png', Buffer.from('abc'), 'image/png');

    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'files-bucket',
      Key: '2026/10/a.png',
      ContentType: 'image/png',
      ContentLength: 3,
    });
  });

  it('streams the body of an object', async () => {
    send.mockResolvedValue({ Body: Readable.from([Buffer.from('abc')]) });

    const stream = await storage.getStream('2026/10/a.png');

    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk as Uint8Array));
    expect(Buffer.concat(chunks).toString()).toBe('abc');
    expect((send.mock.calls[0][0] as GetObjectCommand).input).toMatchObject({ Key: '2026/10/a.png' });
  });

  it('fails when the storage answers no readable body', async () => {
    await expect(storage.getStream('k')).rejects.toThrow('no readable body');
  });

  it('deletes by key and offers no direct url', async () => {
    await storage.delete('2026/10/a.png');

    expect(send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectCommand);
    await expect(storage.getDownloadUrl()).resolves.toBeNull();
  });
});
