// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../../../common/constants/global/error.json';
import * as CONSTANTS_USER_ERROR from '../../../repositories/user/constants/user.errors.json';
import * as CONSTANTS_REFRESH_TOKEN_ERROR from '../../../repositories/refresh-token/constants/refresh-token.errors.json';
import * as codeError from '../constants/error-message.json';
import * as CONSTANTS_MFA_ERROR from '../../mfa/constants/mfa.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

// Wrong credentials or an unknown email answer a normal body (not an error) so an account is not revealed.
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
  VALIDATE_EMAIL: [{ status: HttpStatus.BAD_REQUEST, entry: codeError.getRandomCode }],
  VERIFICATION_CODE: [{ status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_GLOBAL_ERROR.credentialIdentifier }],
  LOGIN: [credentialAuthMissing, lockedOut, lockoutFailed],
  MFA: [{ status: HttpStatus.UNAUTHORIZED, entry: CONSTANTS_MFA_ERROR.challengeInvalid }, lockedOut, lockoutFailed],
  CHANGE_PASSWORD: [credentialAuthMissing, lockedOut, lockoutFailed],
  RECOVER_PASSWORD: [credentialAuthMissing, { status: HttpStatus.UNAUTHORIZED, entry: codeError.recoveryRequired }],
  REFRESH: [{ status: HttpStatus.UNAUTHORIZED, entry: CONSTANTS_REFRESH_TOKEN_ERROR.invalidRefreshToken }],
  LOGOUT: [],
  VALIDATE_SESSION: [],
} satisfies Record<string, ApiErrorDoc[]>;
