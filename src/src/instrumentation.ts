// Must be the FIRST import of main.ts: the OpenTelemetry instrumentations patch `express` and `pg` when they are
// loaded, so tracing has to start before the application imports them. With CommonJS this needs no change to the
// start command (`node dist/main`). Both tools are off unless their variable is set (docs/adr/0006).

// services
import { EnvironmentService } from './common/service/environment.service';

// observability
import { initSentry } from './common/observability/sentry';
import { startTracing } from './common/observability/tracing';

// constants
import { OTEL_SAMPLE_RATIO_DEFAULT, OTEL_SAMPLE_RATIO_LOCAL } from './common/constants/global/observability.constants';

const environment = new EnvironmentService();
const appEnv = environment.get('APP_ENV').trim() || 'local';

startTracing({
  endpoint: environment.get('OTEL_EXPORTER_OTLP_ENDPOINT'),
  serviceName: environment.get('OTEL_SERVICE_NAME').trim() || undefined,
  sampleRatio: environment.getRatio(
    'OTEL_TRACES_SAMPLER_ARG',
    appEnv === 'local' ? OTEL_SAMPLE_RATIO_LOCAL : OTEL_SAMPLE_RATIO_DEFAULT
  ),
});

initSentry({ dsn: environment.get('SENTRY_DSN'), environment: appEnv });
