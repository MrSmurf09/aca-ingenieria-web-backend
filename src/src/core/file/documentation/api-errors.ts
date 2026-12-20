// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_FILE_ERROR from '../../../repositories/file/constants/file.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

const notFound: ApiErrorDoc[] = [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_FILE_ERROR.notFound }];

export const API_ERRORS = {
  UPLOAD: [
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_FILE_ERROR.missingFile },
    { status: HttpStatus.PAYLOAD_TOO_LARGE, entry: CONSTANTS_FILE_ERROR.tooLarge },
    { status: HttpStatus.UNSUPPORTED_MEDIA_TYPE, entry: CONSTANTS_FILE_ERROR.typeNotAllowed },
  ],
  GET_FILE: notFound,
  CONTENT: notFound,
  REMOVE: [...notFound, { status: HttpStatus.CONFLICT, entry: CONSTANTS_FILE_ERROR.managedByAnotherFlow }],
} satisfies Record<string, ApiErrorDoc[]>;
