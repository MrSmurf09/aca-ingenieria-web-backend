// libraries
import { trace } from '@opentelemetry/api';

// observability
import { shutdownTracing, startTracing } from './tracing';

describe('startTracing signals', () => {
  const SIGNAL_VARIABLES = ['OTEL_METRICS_EXPORTER', 'OTEL_LOGS_EXPORTER'] as const;
  const saved = SIGNAL_VARIABLES.map((name) => process.env[name]);

  afterEach(async () => {
    await shutdownTracing();
    SIGNAL_VARIABLES.forEach((name, index) => {
      if (saved[index] === undefined) delete process.env[name];
      else process.env[name] = saved[index];
    });
  });

  it('exports traces only: the standard endpoint variable must not turn on metrics or logs', () => {
    SIGNAL_VARIABLES.forEach((name) => delete process.env[name]);

    startTracing({ endpoint: 'http://localhost:4318', spanProcessors: [] });

    expect(process.env.OTEL_METRICS_EXPORTER).toBe('none');
    expect(process.env.OTEL_LOGS_EXPORTER).toBe('none');
  });

  it('keeps what the operator already chose for a signal', () => {
    process.env.OTEL_METRICS_EXPORTER = 'otlp';

    startTracing({ endpoint: 'http://localhost:4318', spanProcessors: [] });

    expect(process.env.OTEL_METRICS_EXPORTER).toBe('otlp');
  });
});

describe('startTracing (AC10)', () => {
  it('creates nothing without an endpoint', async () => {
    expect(startTracing({})).toBeUndefined();
    expect(startTracing({ endpoint: '   ' })).toBeUndefined();

    // No SDK registered: spans are the API's no-op ones.
    expect(trace.getTracer('test').startSpan('probe').isRecording()).toBe(false);
    await expect(shutdownTracing()).resolves.toBeUndefined();
  });
});
