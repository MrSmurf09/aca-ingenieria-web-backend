export const API_OPERATION = {
  HEALTH: {
    summary: 'Liveness check',
    description:
      'This endpoint reports that the process is alive. It does not require authentication and does not check any dependency.',
  },
  READY: {
    summary: 'Readiness check',
    description:
      'This endpoint reports whether the API can serve traffic, checking its dependencies (database and Redis) and reporting each connection as `up` or `down`. It does not require authentication and never exposes internal details.',
  },
};
