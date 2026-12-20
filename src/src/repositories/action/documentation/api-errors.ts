// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_ACTION_ERROR from '../constants/action.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  GET_ALL: [],
  CREATE: [{ status: HttpStatus.CONFLICT, entry: CONSTANTS_ACTION_ERROR.keyAlreadyExists }],
  UPDATE: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_ACTION_ERROR.notFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_ACTION_ERROR.keyAlreadyExists },
  ],
  REMOVE: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_ACTION_ERROR.notFound }],
} satisfies Record<string, ApiErrorDoc[]>;
