// libraries
import { HttpStatus } from '@nestjs/common';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

// constant
import * as ERRORS from '../constants/log-viewer.errors.json';

export const API_ERRORS = {
  LIST: [],
  MODULES: [],
  DETAIL: [{ status: HttpStatus.NOT_FOUND, entry: ERRORS.logNotFound }],
  ERRORS: [],
  ERROR_DETAIL: [{ status: HttpStatus.NOT_FOUND, entry: ERRORS.logNotFound }],
} satisfies Record<string, ApiErrorDoc[]>;
