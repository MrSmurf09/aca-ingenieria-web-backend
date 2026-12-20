// libraries
import { ApiProperty } from '@nestjs/swagger';

// Shape of every error answered by GlobalExceptionFilter; it only describes the response in the OpenAPI document.
export class ApiErrorResponseDto {
  @ApiProperty({ description: 'HTTP status of the response.', example: 409 })
  statusCode!: number;

  @ApiProperty({
    description:
      'Stable code of the error; the client decides with it. Absent on errors that have no catalog entry (e.g. validation).',
    example: 'USER-001',
    required: false,
  })
  errorCode?: string;

  @ApiProperty({
    description:
      'Text for people, in the language of the `Accept-Language` header (`en` or `es`, `en` by default). Validation errors answer a list of texts in English.',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'A user with this email already exists.',
  })
  message!: string | string[];

  @ApiProperty({
    description: 'Id of the request (`x-request-id`), to find its rows in `log` and `log_error`.',
    example: '0b0f7e7c-4c6e-4d0e-9b8a-6f1f3c2a9d11',
    required: false,
  })
  requestId?: string;

  @ApiProperty({ description: 'Moment of the error, ISO 8601.', example: '2026-10-21T14:30:00.000Z' })
  timestamp!: string;
}
