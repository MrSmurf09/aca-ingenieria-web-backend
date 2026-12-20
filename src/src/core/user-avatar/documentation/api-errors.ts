// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_FILE_ERROR from '../../../repositories/file/constants/file.errors.json';
import * as CONSTANTS_USER_ERROR from '../../../repositories/user/constants/user.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  SET_MY_AVATAR: [
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_FILE_ERROR.missingFile },
    { status: HttpStatus.PAYLOAD_TOO_LARGE, entry: CONSTANTS_FILE_ERROR.tooLarge },
    { status: HttpStatus.UNSUPPORTED_MEDIA_TYPE, entry: CONSTANTS_FILE_ERROR.typeNotAllowed },
  ],
  REMOVE_MY_AVATAR: [],
  GET_USER_AVATAR: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound },
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_FILE_ERROR.notFound },
  ],
  REMOVE_USER_AVATAR: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound }],
} satisfies Record<string, ApiErrorDoc[]>;
