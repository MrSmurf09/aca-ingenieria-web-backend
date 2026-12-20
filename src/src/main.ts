// Observability: must stay the first import (it patches express and pg before they are loaded).
import './instrumentation';

// Libraries
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import session from 'express-session';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import timezone from 'dayjs/plugin/timezone';
import { Logger, ValidationPipe } from '@nestjs/common';

// Config
import { applyApiVersioning } from './common/config/api-versioning.config';
import { applyHttpSecurity, parseCorsOrigins } from './common/config/http-security.config';

// Validation
import { createValidationException } from './common/validation/validation-exception.factory';

// Module
import { AppModule } from './app.module';

// Documentation
import { apiReferenceInit } from './infrastructure/documentation/api-reference';

// Middleware documentation
import { DocumentationSessionMiddleware } from './infrastructure/documentation/middleware/documentation.middleware';

// Logs
import { logger as winstonLogger } from './infrastructure/winston/logger.winston';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';

// Config dayjs
dayjs.extend(utc);
dayjs.extend(timezone);

// Environment variables
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
// Reverse proxies between the client and the app (0 = none). Needed so rate limits see the real client IP.
const TRUST_PROXY_HOPS = process.env.TRUST_PROXY_HOPS ? Number(process.env.TRUST_PROXY_HOPS) : 0;

async function bootstrap() {
  try {
    const logger = new Logger('Bootstrap');
    logger.debug('🚀 Aplicación iniciando...');

    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
      // Every Nest Logger (services, framework) goes through Winston, so all lines share the same format/context.
      logger: winstonLogger,
    });

    // SIGTERM/SIGINT run Nest's shutdown hooks: /ready turns 503, requests drain, the database closes
    // (ShutdownService). docker-entrypoint.sh execs node, so the signal reaches this process.
    app.enableShutdownHooks();

    // Express ignores X-Forwarded-For unless told how many proxies to trust, so a client cannot spoof its IP.
    if (TRUST_PROXY_HOPS > 0) app.set('trust proxy', TRUST_PROXY_HOPS);

    applyApiVersioning(app);

    // Security headers, CORS allowlist (CORS_ORIGINS), body size limit and server timeouts.
    applyHttpSecurity(app, parseCorsOrigins(process.env.CORS_ORIGINS));

    // Validation data
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        // Query strings arrive as strings: DTOs convert them with @Type() (e.g. ?page=2 -> 2).
        transform: true,
        // 400 with errorCode VALIDATION-001 and per-field details in the request language.
        exceptionFactory: createValidationException,
      })
    );

    // Request context (x-request-id + access log). Must be the first middleware so every later log carries the id.
    const requestContextMiddleware = new RequestContextMiddleware();
    app.use(requestContextMiddleware.use.bind(requestContextMiddleware));

    app.use(
      session({
        secret: process.env.SESSION_SECRET!,
        resave: false,
        saveUninitialized: false,
        cookie: { maxAge: 12 * 60 * 60 * 1000 },
      })
    );

    const documentationSessionMiddleware = new DocumentationSessionMiddleware();
    app.use('/api/v1/documentation', documentationSessionMiddleware.use.bind(documentationSessionMiddleware));

    // API reference (Scalar)
    apiReferenceInit(app);

    // Init server
    await app.listen(PORT);
    logger.verbose(`✅ Servidor corriendo en: http://localhost:${PORT}`);
  } catch (error) {
    console.error('❌ Error al iniciar la aplicación:', error);
    process.exit(1);
  }
}

// Last-resort handlers: log with the Winston format before exiting, otherwise the stack is lost in the container.
process.on('unhandledRejection', (reason: unknown) => {
  winstonLogger.error(
    reason instanceof Error ? reason : `Unhandled rejection: ${String(reason)}`,
    undefined,
    'Process'
  );
});
process.on('uncaughtException', (error: Error) => {
  winstonLogger.error(error, undefined, 'Process');
  process.exit(1);
});

void bootstrap();
