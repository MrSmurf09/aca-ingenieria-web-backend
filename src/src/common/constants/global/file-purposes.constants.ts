// constants
import * as FILE_PURPOSE from './file-purposes.json';

// What a stored file is for. Set by the code that calls `FileService.store`, never by the client. A project adds its own
// purposes to `file-purposes.json`.
export type FilePurpose = (typeof FILE_PURPOSE)[keyof typeof FILE_PURPOSE];

export const FILE_PURPOSES: readonly FilePurpose[] = Object.values(FILE_PURPOSE);

// Purposes whose files another flow manages (the pointer lives elsewhere), so the generic file routes must not delete
// them: the profile photo is replaced or removed through `/user-avatar`.
export const MANAGED_FILE_PURPOSES: readonly FilePurpose[] = [FILE_PURPOSE.AVATAR];

export const isFilePurpose = (value: unknown): value is FilePurpose =>
  typeof value === 'string' && FILE_PURPOSES.includes(value);
