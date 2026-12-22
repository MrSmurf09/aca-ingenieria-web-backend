// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as ERRORS from '../../../repositories/incident/constants/incident.errors.json';
import * as APARTMENT_ERRORS from '../../../repositories/apartment/constants/apartment.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  LIST: [],
  FIND_ONE: [{ status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound }],
  CREATE: [{ status: HttpStatus.NOT_FOUND, entry: APARTMENT_ERRORS.notFound }],
  UPDATE: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
  CHANGE_STATUS: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.badTransition },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
  COMMENT: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
  REMOVE: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.wrongStatus },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
