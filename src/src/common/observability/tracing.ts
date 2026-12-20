// libraries
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { ParentBasedSampler, SpanProcessor, TraceIdRatioBasedSampler } from '@opentelemetry/sdk-trace';

// constants
import { OTEL_SAMPLE_RATIO_DEFAULT, OTEL_SERVICE_NAME_DEFAULT } from '../constants/global/observability.constants';

export interface TracingOptions {
  // OTEL_EXPORTER_OTLP_ENDPOINT. Empty: tracing stays off and nothing is created.
  endpoint?: string;
  serviceName?: string;
  sampleRatio?: number;
  // Replaces the OTLP exporter; the tests read the spans from an in-memory one.
  spanProcessors?: SpanProcessor[];
}

export interface TracingHandle {
  // Flushes the pending spans and stops the exporter (part of the graceful shutdown).
  shutdown: () => Promise<void>;
}

let current: TracingHandle | undefined;

// Must run before `express` and `pg` are loaded (src/instrumentation.ts is main.ts's first import), because the
// instrumentations patch those modules when they are required.
export function startTracing(options: TracingOptions): TracingHandle | undefined {
  const endpoint = options.endpoint?.trim();
  if (!endpoint || current) return current;

  // NodeSDK also reads the standard OTEL_EXPORTER_OTLP_ENDPOINT to export metrics and logs. This base only traces
  // (docs/adr/0006), so those signals stay off unless the operator chose an exporter for them.
  process.env.OTEL_METRICS_EXPORTER ??= 'none';
  process.env.OTEL_LOGS_EXPORTER ??= 'none';

  const sdk = new NodeSDK({
    serviceName: options.serviceName || OTEL_SERVICE_NAME_DEFAULT,
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(options.sampleRatio ?? OTEL_SAMPLE_RATIO_DEFAULT),
    }),
    ...(options.spanProcessors
      ? { spanProcessors: options.spanProcessors }
      : { traceExporter: new OTLPTraceExporter({ url: `${endpoint.replace(/\/+$/, '')}/v1/traces` }) }),
    instrumentations: [new HttpInstrumentation(), new ExpressInstrumentation(), new PgInstrumentation()],
  });
  sdk.start();

  current = {
    shutdown: async () => {
      current = undefined;
      await sdk.shutdown();
    },
  };
  return current;
}

// Called by ShutdownService once the HTTP server has drained, so the last spans are not lost.
export async function shutdownTracing(): Promise<void> {
  await current?.shutdown();
}
