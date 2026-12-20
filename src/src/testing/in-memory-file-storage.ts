// libraries
import { Readable } from 'node:stream';

// storage
import { FileStorage } from '../common/storage/file-storage.interface';

// Test double for the S3 storage: the suites must not depend on AWS. It is the only other FileStorage in the project.
export class InMemoryFileStorage implements FileStorage {
  readonly objects = new Map<string, { body: Buffer; mime: string }>();

  put(key: string, body: Buffer, mime: string): Promise<void> {
    this.objects.set(key, { body, mime });
    return Promise.resolve();
  }

  getStream(key: string): Promise<Readable> {
    const object = this.objects.get(key);
    if (!object) return Promise.reject(new Error(`No such key: ${key}`));
    return Promise.resolve(Readable.from([object.body]));
  }

  getDownloadUrl(): Promise<string | null> {
    return Promise.resolve(null);
  }

  delete(key: string): Promise<void> {
    this.objects.delete(key);
    return Promise.resolve();
  }
}
