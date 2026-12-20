// libraries
import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiOperation, ApiOperationOptions, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { STATUS_CODES } from 'node:http';

// constants
import { SUPPORTED_LOCALES } from '../../../common/constants/global/locale.constants';
import { defaultErrorResponses } from '../constants/swagger-responses';

// dto
import { ApiErrorResponseDto } from '../dto/api-error-response.dto';

// exceptions
import { ErrorEntry } from '../../../common/exceptions/app.exception';

// interface
import { ApiErrorDoc } from '../interfaces/api-error-doc.interface';

const EXAMPLE_REQUEST_ID = '0b0f7e7c-4c6e-4d0e-9b8a-6f1f3c2a9d11';
const EXAMPLE_TIMESTAMP = '2026-10-21T14:30:00.000Z';

// One response per status: the default ones plus those of the declared errors, with every code listed in the
// description and one example per code and language.
function buildErrorResponses(errors: ApiErrorDoc[]) {
  const byStatus = new Map<number, ErrorEntry[]>();
  for (const [status, { errors: defaults }] of Object.entries(defaultErrorResponses)) {
    byStatus.set(
      Number(status),
      defaults.map(({ entry }) => entry)
    );
  }
  for (const { status, entry } of errors) {
    const entries = byStatus.get(status) ?? [];
    if (!entries.some(({ code }) => code === entry.code)) entries.push(entry);
    byStatus.set(status, entries);
  }

  return [...byStatus.entries()]
    .sort(([a], [b]) => a - b)
    .map(([status, entries]) => {
      const base = defaultErrorResponses[status]?.description ?? STATUS_CODES[status] ?? 'Error.';
      const codes = entries.map(({ code, messages }) => `- \`${code}\`: ${messages.en}`).join('\n');
      const examples: Record<string, { value: Record<string, unknown> }> = {};
      const body = { requestId: EXAMPLE_REQUEST_ID, timestamp: EXAMPLE_TIMESTAMP };

      const generic = defaultErrorResponses[status]?.example;
      if (generic) examples[generic.name] = { value: { statusCode: status, message: generic.message, ...body } };
      for (const { code, messages } of entries) {
        for (const locale of SUPPORTED_LOCALES) {
          examples[`${code} (${locale})`] = {
            value: { statusCode: status, errorCode: code, message: messages[locale], ...body },
          };
        }
      }

      return ApiResponse({
        status,
        description: codes ? `${base}\n\nCodes:\n${codes}` : base,
        content: {
          'application/json': {
            schema: { $ref: getSchemaPath(ApiErrorResponseDto) },
            ...(Object.keys(examples).length > 0 && { examples }),
          },
        },
      });
    });
}

// `errors` lists the catalog errors the endpoint can answer (see each module's documentation/api-errors.ts).
export function ApiSwaggerResponse(apiOperation: ApiOperationOptions, errors: ApiErrorDoc[] = []) {
  return applyDecorators(
    ApiOperation(apiOperation),
    ApiExtraModels(ApiErrorResponseDto),
    ...buildErrorResponses(errors)
  );
}
