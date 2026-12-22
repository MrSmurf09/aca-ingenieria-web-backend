// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as ERRORS from '../../../repositories/apartment/constants/apartment.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  LIST: [],
  AVAILABLE_RESIDENTS: [],
  CREATE: [{ status: HttpStatus.CONFLICT, entry: ERRORS.alreadyExists }],
  UPDATE: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.alreadyExists },
  ],
  REMOVE: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.CONFLICT, entry: ERRORS.hasResidents },
  ],
  ASSIGN: [
    { status: HttpStatus.NOT_FOUND, entry: ERRORS.notFound },
    { status: HttpStatus.BAD_REQUEST, entry: ERRORS.userIsNotResident },
    { status: HttpStatus.CONFLICT, entry: ERRORS.alreadyAssigned },
  ],
  UNASSIGN: [{ status: HttpStatus.NOT_FOUND, entry: ERRORS.notAssigned }],
} satisfies Record<string, ApiErrorDoc[]>;
