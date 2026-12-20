// libraries
import { SetMetadata } from '@nestjs/common';

export const AUDIT_METADATA_KEY = 'audit';

export interface AuditOptions {
  /** Short name of the action, e.g. 'User logged in'. */
  action: string;
  /** Module that owns the action, e.g. 'authentication'. */
  module: string;
  description?: string;
}

/** Marks a handler to be written to the `log` table (success and failure), with a redacted payload. */
export const Audit = (options: AuditOptions) => SetMetadata(AUDIT_METADATA_KEY, options);
