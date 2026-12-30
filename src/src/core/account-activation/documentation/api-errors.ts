// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_ACTIVATION_ERROR from '../constants/account-activation.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  ACTIVATE: [
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_ACTIVATION_ERROR.invalidLink },
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_ACTIVATION_ERROR.weakPassword },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
