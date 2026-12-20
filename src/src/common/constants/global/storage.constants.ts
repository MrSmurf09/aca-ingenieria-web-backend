// Uploaded files live in an Amazon S3 bucket (or any S3-compatible service when S3_ENDPOINT is set). Credentials come
// from the AWS default chain (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, or the role of the machine), never from here.
export const S3_BUCKET_ENV = 'S3_BUCKET';
export const S3_REGION_ENV = 'S3_REGION';
// Optional: only for an S3-compatible service that is not AWS.
export const S3_ENDPOINT_ENV = 'S3_ENDPOINT';
export const S3_FORCE_PATH_STYLE_ENV = 'S3_FORCE_PATH_STYLE';

// Stored in `file.driver`, so a future driver does not orphan the objects of this one.
export const STORAGE_DRIVER_S3 = 's3';

// DI token of the FileStorage provider.
export const FILE_STORAGE = Symbol('FILE_STORAGE');

// Detected types a file can have, with the extension its object is stored under. The extension comes from the detected
// type, never from the client's file name. Nothing that can run script when served (HTML, SVG) is on the list.
export const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

// Largest upload (bytes) and the types accepted. A route can ask for stricter rules (profile photo), never looser.
export const FILE_MAX_BYTES_ENV = 'FILE_MAX_BYTES';
export const DEFAULT_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const MAX_CONFIGURABLE_FILE_BYTES = 100 * 1024 * 1024;
export const FILE_ALLOWED_MIME_ENV = 'FILE_ALLOWED_MIME';

// Longest file name kept for display (the object is never stored under it).
export const FILE_NAME_MAX_LENGTH = 255;

// Where the API streams a file when the storage has no direct URL.
export const FILE_CONTENT_PATH = (id: number): string => `/api/v1/file/${id}/content`;

// Profile photo rules: stricter than the global ones (a route may narrow the limits, never widen them).
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
