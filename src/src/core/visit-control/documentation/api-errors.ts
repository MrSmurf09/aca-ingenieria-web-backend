// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as ERRORS from '../../../repositories/visit/constants/visit.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  LIST: [],
  CREATE: [
    { status: HttpStatus.BAD_REQUEST, entry: ERRORS.pastDate },
    { status: HttpStatus.BAD_REQUEST, entry: ERRORS.apartmentRequired },
    { status: HttpStatus.CONFLICT, entry: ERRORS.noApartment },
  ],
  UPDATE: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
    { status: HttpStatus.BAD_REQUEST, entry: ERRORS.pastDate },
  ],
  CANCEL: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
  CHECK_IN: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
    { status: HttpStatus.CONFLICT, entry: ERRORS.notToday },
  ],
  CHECK_OUT: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
  REMOVE: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
