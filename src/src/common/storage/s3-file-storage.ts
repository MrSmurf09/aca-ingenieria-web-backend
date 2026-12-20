// libraries
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';

// storage
import { FileStorage } from './file-storage.interface';

// Objects live in an S3 bucket. The bucket is private: the API streams every object after checking who may read it, so
// no URL is ever handed to the browser.
export class S3FileStorage implements FileStorage {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string
  ) {}

  async put(key: string, body: Buffer, mime: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: mime, ContentLength: body.length })
    );
  }

  async getStream(key: string): Promise<Readable> {
    const { Body } = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!(Body instanceof Readable)) throw new Error('The storage returned an object with no readable body');
    return Body;
  }

  getDownloadUrl(): Promise<string | null> {
    return Promise.resolve(null);
  }

  // S3 answers 204 for a missing key too, so deleting twice is fine.
  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
