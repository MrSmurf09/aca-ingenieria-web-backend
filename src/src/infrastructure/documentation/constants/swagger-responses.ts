// libraries
import { HttpStatus } from '@nestjs/common';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../../../common/constants/global/error.json';

// interface
import { ApiErrorDoc } from '../interfaces/api-error-doc.interface';

interface DefaultErrorResponse {
  description: string;
  errors: ApiErrorDoc[];
  // Error without a catalog code (validation, unexpected failure); without it the example would come from the schema.
  example?: { name: string; message: string | string[] };
}

// Statuses every operation can answer, so they are documented even when the endpoint declares no code for them.
export const defaultErrorResponses: Record<number, DefaultErrorResponse> = {
  [HttpStatus.BAD_REQUEST]: {
    description: 'Bad Request - Invalid parameters.',
    errors: [],
    example: { name: 'Validation', message: ['email must be an email'] },
  },
  // The global ThrottlerGuard applies to every route.
  [HttpStatus.TOO_MANY_REQUESTS]: {
    description: 'Too Many Requests - the rate limit was exceeded.',
    errors: [{ status: HttpStatus.TOO_MANY_REQUESTS, entry: CONSTANTS_GLOBAL_ERROR.tooManyAttempts }],
  },
  [HttpStatus.INTERNAL_SERVER_ERROR]: {
    description: 'Internal Server Error.',
    errors: [],
    example: { name: 'Unexpected error', message: 'Internal server error' },
  },
};
