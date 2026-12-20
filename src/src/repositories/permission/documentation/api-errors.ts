// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_PERMISSION_ERROR from '../constants/permission.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  GET_ALL: [],
  CREATE: [
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_PERMISSION_ERROR.workspaceOrActionNotFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_PERMISSION_ERROR.combinationAlreadyExists },
  ],
  REMOVE: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_PERMISSION_ERROR.notFound }],
} satisfies Record<string, ApiErrorDoc[]>;
