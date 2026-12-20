// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_USER_ERROR from '../constants/user.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

const alreadyExists: ApiErrorDoc[] = [
  { status: HttpStatus.CONFLICT, entry: CONSTANTS_USER_ERROR.emailAlreadyExists },
  { status: HttpStatus.CONFLICT, entry: CONSTANTS_USER_ERROR.nickNameAlreadyExists },
];

export const API_ERRORS = {
  UPDATE_USER: alreadyExists,
  ME: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound }],
  LIST_USERS: [],
  FIND_ONE: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound }],
  ADMIN_UPDATE: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound }, ...alreadyExists],
} satisfies Record<string, ApiErrorDoc[]>;
