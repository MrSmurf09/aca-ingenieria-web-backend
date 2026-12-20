// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_PERMISSIONS_ADMIN_ERROR from '../constants/permissions-administration.errors.json';
import * as CONSTANTS_USER_PERMISSION_OVERRIDE_ERROR from '../../../repositories/user-permission-override/constants/user-permission-override.errors.json';

// interface
import { ApiErrorDoc } from '../../../infrastructure/documentation/interfaces/api-error-doc.interface';

export const API_ERRORS = {
  WORKSPACE_TREE: [],
  GET_USER_PERMISSIONS: [{ status: HttpStatus.NOT_FOUND, entry: CONSTANTS_PERMISSIONS_ADMIN_ERROR.userNotFound }],
  ASSIGN_USER_PERMISSIONS: [
    { status: HttpStatus.NOT_FOUND, entry: CONSTANTS_PERMISSIONS_ADMIN_ERROR.userNotFound },
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_PERMISSIONS_ADMIN_ERROR.invalidRoleId },
    { status: HttpStatus.BAD_REQUEST, entry: CONSTANTS_USER_PERMISSION_OVERRIDE_ERROR.invalidPermissionId },
  ],
} satisfies Record<string, ApiErrorDoc[]>;
