// libraries
import { randomUUID } from 'node:crypto';

// constants
import { MIME_EXTENSIONS } from '../constants/global/storage.constants';
import { FilePurpose, isFilePurpose } from '../constants/global/file-purposes.constants';

export const extensionOf = (mime: string): string | null => MIME_EXTENSIONS[mime] ?? null;

// `<purpose>/<yyyy>/<mm>/<uuid>.<ext>`: generated, never built from the client's file name, so nothing a client sends can
// traverse the storage root or collide with another object. The purpose prefix only helps to browse the bucket and to
// write lifecycle or IAM rules per kind; the `file.purpose` column is the source of truth and nothing parses the key
// (objects stored before purposes existed are `<yyyy>/<mm>/<uuid>.<ext>` and stay valid).
export function buildStorageKey(mime: string, purpose: FilePurpose, now: Date = new Date()): string {
  if (!isFilePurpose(purpose)) throw new Error(`Unknown file purpose: ${String(purpose)}`);
  const extension = extensionOf(mime);
  if (!extension) throw new Error(`No storage extension for ${mime}`);
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${purpose}/${year}/${month}/${randomUUID()}.${extension}`;
}
