// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_WORKSPACE_ERROR from '../constants/workspace.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  GET_TREE: [],
  GET_ALL: [],
  CREATE: [
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_WORKSPACE_ERROR.keyAlreadyExists },
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_WORKSPACE_ERROR.parentNotFound },
  ],
  UPDATE: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_WORKSPACE_ERROR.notFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_WORKSPACE_ERROR.keyAlreadyExists },
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_WORKSPACE_ERROR.parentNotFound },
  ],
  REMOVE: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_WORKSPACE_ERROR.notFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_WORKSPACE_ERROR.hasActiveChildren },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
