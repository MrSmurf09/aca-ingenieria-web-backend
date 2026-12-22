// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as AREA from '../../../repositories/common-area/constants/common-area.errors.json';
import * as RESERVATION from '../../../repositories/reservation/constants/reservation.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const COMMON_AREA_API_ERRORS = {
  LIST: [],
  CREATE: [
    { status: HttpStatus.CONFLICT, entry: AREA.alreadyExists },
    { status: HttpStatus.BAD_REQUEST, entry: AREA.badHours },
  ],
  UPDATE: [
    { status: HttpStatus.NOT_FOUND, entry: AREA.notFound },
    { status: HttpStatus.CONFLICT, entry: AREA.alreadyExists },
    { status: HttpStatus.BAD_REQUEST, entry: AREA.badHours },
  ],
  REMOVE: [
    { status: HttpStatus.NOT_FOUND, entry: AREA.notFound },
    { status: HttpStatus.CONFLICT, entry: AREA.hasReservations },
  ],
} satisfies Record<string, ApiErrorDoc[]>;

export const RESERVATION_API_ERRORS = {
  LIST: [],
  CREATE: [
    { status: HttpStatus.CONFLICT, entry: RESERVATION.overlap },
    { status: HttpStatus.BAD_REQUEST, entry: RESERVATION.outOfHours },
    { status: HttpStatus.BAD_REQUEST, entry: RESERVATION.past },
    { status: HttpStatus.CONFLICT, entry: RESERVATION.inactiveArea },
    { status: HttpStatus.CONFLICT, entry: RESERVATION.noApartment },
    { status: HttpStatus.BAD_REQUEST, entry: RESERVATION.apartmentRequired },
  ],
  CANCEL: [
    { status: HttpStatus.NOT_FOUND, entry: RESERVATION.notFound },
    { status: HttpStatus.CONFLICT, entry: RESERVATION.wrongStatus },
  ],
  APPROVE: [
    { status: HttpStatus.NOT_FOUND, entry: RESERVATION.notFound },
    { status: HttpStatus.CONFLICT, entry: RESERVATION.wrongStatus },
  ],
  REJECT: [
    { status: HttpStatus.NOT_FOUND, entry: RESERVATION.notFound },
    { status: HttpStatus.CONFLICT, entry: RESERVATION.wrongStatus },
  ],
  REMOVE: [{ status: HttpStatus.NOT_FOUND, entry: RESERVATION.notFound }],
} satisfies Record<string, ApiErrorDoc[]>;
