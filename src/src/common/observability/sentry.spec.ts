// libraries
import request from 'supertest';
import type { App } from 'supertest/types';
import * as Sentry from '@sentry/nestjs';
import { SpanKind } from '@opentelemetry/api';
import { InMemorySpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace';
import { Controller, HttpStatus, INestApplication, Post } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';

// observability
import { closeSentry, initSentry, scrubSentryEvent } from './sentry';
import { shutdownTracing, startTracing } from './tracing';

// filters, context, exceptions
import { GlobalExceptionFilter } from '../filters/global-exception.filter';
import { setRequestUser } from '../context/request-context';
import { RequestContextMiddleware } from '../middleware/request-context.middleware';
import { AppException } from '../exceptions/app.exception';

// services
import { ErrorMessageService } from '../service/error-message.service';
import { LogsErrorService } from '../../repositories/logs-error/logs-error.service';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';

const SAMPLE_PASSWORD = 'Hunter2-sample-value'; // pragma: allowlist secret
const SAMPLE_TOKEN = 'tok-sample-value-123'; // pragma: allowlist secret

// Sentry drops an error identical to the previous one, so every failure gets its own message.
let failures = 0;

@Controller('boom')
class BoomController {
  @Post('server-error')
  serverError(): never {
    setRequestUser(7);
    throw new Error(`database exploded ${++failures}`);
  }

  @Post('catalog-error')
  catalogError(): never {
    throw new AppException(CONSTANTS_GLOBAL_ERROR.credentialAuth, HttpStatus.BAD_REQUEST);
  }
}

interface Captured {
  tags?: Record<string, string>;
  user?: { id?: string; email?: string };
  request?: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

describe('Sentry (AC11, AC12) next to OpenTelemetry', () => {
  const events: Captured[] = [];
  const exporter = new InMemorySpanExporter();
  let app: INestApplication;

  const send = (path: string) =>
    request(app.getHttpServer() as App)
      .post(`/boom/${path}`)
      .set('x-request-id', 'sentry-req-1')
      .set('authorization', `Bearer ${SAMPLE_TOKEN}`)
      .set('cookie', `session=${SAMPLE_TOKEN}`)
      .send({ password: SAMPLE_PASSWORD, token: SAMPLE_TOKEN });

  beforeAll(async () => {
    startTracing({
      endpoint: 'http://localhost:4318',
      sampleRatio: 1,
      spanProcessors: [new SimpleSpanProcessor({ exporter })],
    });
    initSentry({
      dsn: 'https://publickey@sentry.example.invalid/1', // pragma: allowlist secret
      environment: 'test',
      transport: () => ({
        send: (envelope) => {
          for (const [header, payload] of envelope[1]) {
            if ((header as { type: string }).type === 'event') events.push(payload as Captured);
          }
          return Promise.resolve({});
        },
        flush: () => Promise.resolve(true),
      }),
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [BoomController],
      providers: [
        ErrorMessageService,
        { provide: LogsErrorService, useValue: { saveError: () => Promise.resolve() } },
        {
          provide: APP_FILTER,
          useFactory: (logs: LogsErrorService, messages: ErrorMessageService) =>
            new GlobalExceptionFilter(logs, messages),
          inject: [LogsErrorService, ErrorMessageService],
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    const middleware = new RequestContextMiddleware();
    app.use(middleware.use.bind(middleware));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await closeSentry();
    await shutdownTracing();
  });

  beforeEach(() => {
    events.length = 0;
    exporter.reset();
  });

  it('sends a thrown 500 with requestId and userId, and nothing from the request (AC11)', async () => {
    await send('server-error').expect(500);
    await Sentry.flush(1000);

    expect(events).toHaveLength(1);
    expect(events[0].tags).toMatchObject({ requestId: 'sentry-req-1' });
    expect(events[0].user).toEqual({ id: '7' });
    const serialized = JSON.stringify(events[0]);
    for (const secret of [SAMPLE_PASSWORD, SAMPLE_TOKEN, 'authorization', 'cookie']) {
      expect(serialized.toLowerCase()).not.toContain(secret.toLowerCase());
    }
    expect(events[0].request).toBeUndefined();
  });

  it('does not send 4xx catalog errors (AC12)', async () => {
    await send('catalog-error').expect(400);
    await Sentry.flush(1000);

    expect(events).toHaveLength(0);
  });

  it('keeps tracing alive while Sentry is on: both see the failing request', async () => {
    await send('server-error').expect(500);
    await Sentry.flush(1000);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(events).toHaveLength(1);
    const server = exporter.getFinishedSpans().find((span) => span.kind === SpanKind.SERVER);
    expect(server).toBeDefined();
  });

  it('scrubs an event that carries a body, headers, cookies, a query string and sensitive extras', () => {
    const scrubbed = scrubSentryEvent({
      type: undefined,
      request: {
        method: 'POST',
        url: 'https://api.example.com/api/v1/auth/login?token=abc#frag',
        data: { password: SAMPLE_PASSWORD },
        headers: { authorization: `Bearer ${SAMPLE_TOKEN}` },
        cookies: { session: SAMPLE_TOKEN },
        query_string: `token=${SAMPLE_TOKEN}`,
      },
      user: { id: '7', email: 'ada@example.com', ip_address: '10.0.0.1' },
      extra: { password: SAMPLE_PASSWORD, note: 'kept' },
      breadcrumbs: [{ message: `GET /x?token=${SAMPLE_TOKEN}` }],
    });

    expect(scrubbed.request).toEqual({ method: 'POST', url: 'https://api.example.com/api/v1/auth/login' });
    expect(scrubbed.user).toEqual({ id: '7' });
    expect(scrubbed.extra).toEqual({ password: '[REDACTED]', note: 'kept' });
    expect(scrubbed.breadcrumbs).toBeUndefined();
    expect(JSON.stringify(scrubbed)).not.toContain(SAMPLE_TOKEN);
  });

  it('masks the emails that a database error echoes in the exception message', () => {
    const scrubbed = scrubSentryEvent({
      type: undefined,
      exception: { values: [{ type: 'QueryFailedError', value: 'Key (email)=(ada@example.com) already exists.' }] },
    });

    expect(scrubbed.exception?.values?.[0].value).toBe('Key (email)=(ad***@example.com) already exists.');
  });
});
