// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../../../common/constants/global/error.json';
import * as CONSTANTS_USER_ERROR from '../../../repositories/user/constants/user.errors.json';
import * as CONSTANTS_MFA_ERROR from '../constants/mfa.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

const invalidCode: ApiErrorDoc = { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_MFA_ERROR.invalidCode };
const credentialAuthMissing: ApiErrorDoc = {
  status: HttpStatus.BAD_REQUEST,
  entry: CONSTANTS_GLOBAL_ERROR.credentialAuth,
};
const lockedOut: ApiErrorDoc = { status: HttpStatus.TOO_MANY_REQUESTS, entry: CONSTANTS_GLOBAL_ERROR.tooManyAttempts };
const lockoutFailed: ApiErrorDoc = {
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  entry: CONSTANTS_USER_ERROR.lockoutUpdateFailed,
};

export const API_ERRORS = {
  STATUS: [],
  SETUP: [
    credentialAuthMissing,
    invalidCode,
    lockedOut,
    lockoutFailed,
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_MFA_ERROR.alreadyEnabled },
  ],
  CONFIRM: [
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_MFA_ERROR.alreadyEnabled },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_MFA_ERROR.noSetupInProgress },
    invalidCode,
  ],
  DISABLE: [credentialAuthMissing, invalidCode, lockedOut, lockoutFailed],
  RECOVERY_CODES: [credentialAuthMissing, invalidCode, lockedOut, lockoutFailed],
} satisfies Record<string, ApiErrorDoc[]>;
