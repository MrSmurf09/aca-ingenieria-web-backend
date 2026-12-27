export const API_OPERATION = {
  LIST: {
    summary: 'List the audit trail',
    description:
      'What the application recorded, newest first. Filter by module, action, method, result, account, day range and text. Administrators only; secrets are never returned.',
  },
  MODULES: {
    summary: 'List the modules that wrote entries',
    description: 'The distinct modules found in the audit trail, to fill a filter.',
  },
  DETAIL: {
    summary: 'Read one audit entry',
    description: 'The entry with its redacted params, query and body, and the server errors of the same request.',
  },
  ERRORS: {
    summary: 'List the server errors',
    description: 'Errors the server recorded, newest first. Filter by level, error code, route, day range and text.',
  },
  ERROR_DETAIL: {
    summary: 'Read one server error',
    description: 'The error with its stack and redacted request, and the audit entries of the same request.',
  },
};
