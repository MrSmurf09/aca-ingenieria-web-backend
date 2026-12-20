// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import * as winston from 'winston';
import Transport from 'winston-transport';
import { INestApplication } from '@nestjs/common';
import { SpanKind } from '@opentelemetry/api';
import { InMemorySpanExporter, ReadableSpan, SimpleSpanProcessor } from '@opentelemetry/sdk-trace';

// observability
import { shutdownTracing, startTracing } from './tracing';

// logs
import { logger, withRequestContext } from '../../infrastructure/winston/logger.winston';

// constants
import * as HEALTH_ENDPOINTS from '../../core/health/constants/health.endpoints.json';

class CollectTransport extends Transport {
  readonly lines: Record<string, unknown>[] = [];

  log(info: Record<string, unknown>, next: () => void): void {
    this.lines.push(info);
    next();
  }
}

// AC9. The instrumentations patch `express` and `pg` when they are loaded, so tracing starts first and the application
// is imported afterwards (spike result in .sdd/base-hardening-phase-4/tasks.md: this works in-process).
describe('Tracing (integration)', () => {
  const exporter = new InMemorySpanExporter();
  const collected = new CollectTransport({ format: withRequestContext() });
  let app: INestApplication;

  beforeAll(async () => {
    startTracing({
      endpoint: 'http://localhost:4318',
      sampleRatio: 1,
      spanProcessors: [new SimpleSpanProcessor({ exporter })],
    });
    (logger as unknown as { logger: winston.Logger }).logger.add(collected);

    const { createTestApp } = await import('../../testing/create-test-app');
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
    await shutdownTracing();
  });

  it('records the HTTP and pg spans of a request and puts traceId and requestId in its log lines', async () => {
    exporter.reset();
    collected.lines.length = 0;

    const response = await request(app.getHttpServer() as App)
      .get(`/api/v1/${HEALTH_ENDPOINTS.READY}`)
      .set('x-request-id', 'trace-req-1')
      .expect(200);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const spans: ReadableSpan[] = exporter.getFinishedSpans();
    const http = spans.find((span) => span.kind === SpanKind.SERVER);
    const pg = spans.find((span) => span.name.startsWith('pg'));
    expect(http).toBeDefined();
    expect(pg).toBeDefined();
    expect(pg?.spanContext().traceId).toBe(http?.spanContext().traceId);
    expect(response.headers['x-request-id']).toBe('trace-req-1');

    const access = collected.lines.find((line) => line.context === 'HttpAccess');
    expect(access).toMatchObject({ requestId: 'trace-req-1', traceId: http?.spanContext().traceId });
  });
});
