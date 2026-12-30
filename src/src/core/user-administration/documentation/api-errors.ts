// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_USER_ERROR from '../../../repositories/user/constants/user.errors.json';
import * as CONSTANTS_ACTIVATION_ERROR from '../../account-activation/constants/account-activation.errors.json';
import * as CONSTANTS_PERMISSIONS_ADMIN_ERROR from '../../permissions-administration/constants/permissions-administration.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  CREATE_USER: [
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_PERMISSIONS_ADMIN_ERROR.invalidRoleId },
    { status: HttpStatus.FORBIDDEN, entry: CONSTANTS_USER_ERROR.cannotAssignRole },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_USER_ERROR.emailAlreadyExists },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_USER_ERROR.nickNameAlreadyExists },
  ],
  RESEND_ACTIVATION: [
    { status: HttpStatus.FORBIDDEN, entry: CONSTANTS_USER_ERROR.cannotAssignRole },
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_ACTIVATION_ERROR.alreadyActive },
  ],
  TEMPORARY_PASSWORD: [
    { status: HttpStatus.FORBIDDEN, entry: CONSTANTS_USER_ERROR.cannotAssignRole },
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_ACTIVATION_ERROR.alreadyActive },
  ],
  REMOVE_USER: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_USER_ERROR.notFound },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_USER_ERROR.cannotDeleteSelf },
    { status: HttpStatus.CONFLICT, entry: CONSTANTS_USER_ERROR.cannotDeleteLastAdmin },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
