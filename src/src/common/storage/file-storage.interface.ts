// libraries
import { Readable } from 'node:stream';

// Where uploaded objects live. Implementations only know keys and bytes: ownership, limits and types are the
// service's job.
export interface FileStorage {
  put(key: string, body: Buffer, mime: string): Promise<void>;
  getStream(key: string): Promise<Readable>;
  // A temporary URL the client can fetch directly, or null when the API itself must stream the object (local).
  getDownloadUrl(key: string, ttlSeconds: number): Promise<string | null>;
  // Deleting an object that does not exist is not an error.
  delete(key: string): Promise<void>;
}
