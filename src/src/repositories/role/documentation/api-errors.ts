// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_ROLE_ERROR from '../constants/role.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  GET_ALL: [],
  CREATE: [{ status: HttpStatus.CONFLICT, entry: CONSTANTS_ROLE_ERROR.keyAlreadyExists }],
  UPDATE: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_ROLE_ERROR.notFound }],
  ASSIGN_PERMISSIONS: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_ROLE_ERROR.notFound },
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_ROLE_ERROR.invalidPermissionId },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
