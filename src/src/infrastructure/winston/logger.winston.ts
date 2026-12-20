import dayjs from 'dayjs';
import { trace } from '@opentelemetry/api';
import * as winston from 'winston';
import 'winston-daily-rotate-file';
import utc from 'dayjs/plugin/utc';
import { WinstonModule } from 'nest-winston';
import timezone from 'dayjs/plugin/timezone';

import { getRequestContext } from '../../common/context/request-context';

const APP_ENV = process.env.APP_ENV?.trim() || 'local';

dayjs.extend(utc);
dayjs.extend(timezone);

// Adds requestId / userId of the current request (AsyncLocalStorage) to every log line, so they can be correlated.
// When tracing is on, the active span's traceId / spanId go along; with it off there is no span and the fields are absent.
export const withRequestContext = winston.format((info) => {
  const context = getRequestContext();
  if (context) {
    info.requestId = context.requestId;
    if (context.userId !== undefined) info.userId = context.userId;
  }
  const span = trace.getActiveSpan()?.spanContext();
  if (span && trace.isSpanContextValid(span)) {
    info.traceId = span.traceId;
    info.spanId = span.spanId;
  }
  return info;
});

// Keeps the useful fields of a log line as one flat object (stack and context included).
const toLogLine = (info: winston.Logform.TransformableInfo) => ({
  timestamp: info.timestamp,
  level: info.level,
  requestId: info.requestId,
  traceId: info.traceId,
  spanId: info.spanId,
  userId: info.userId,
  context: info.context,
  message: info.message,
  stack: info.stack,
  ...(info.meta ? { meta: info.meta } : {}),
});

const customDailyRotationFile = (level: string, filename: string) => {
  return new winston.transports.DailyRotateFile({
    filename,
    level,
    format: winston.format.combine(
      winston.format.timestamp({
        format: () => dayjs().tz('America/Bogota').format('YYYY-MM-DD HH:mm:ss'),
      }),
      withRequestContext(),
      winston.format.printf((info) => `${JSON.stringify(toLogLine(info))}\n`)
    ),
    datePattern: 'YYYY-MM-DD',
    zippedArchive: false,
    maxFiles: '30d',
  });
};

// Log files are only written in local development. Anywhere else the container filesystem is read-only
// and the logs go to stdout, so the file transports must not even be created (they make ./logs on load).
const fileTransports = () => [
  customDailyRotationFile('error', 'logs/error/error.log'),
  customDailyRotationFile('info', 'logs/success/success.log'),
];

export const logger = WinstonModule.createLogger({
  transports:
    APP_ENV === 'local'
      ? [
          ...fileTransports(),
          new winston.transports.Console({
            level: 'info',
            format: winston.format.combine(
              winston.format.colorize(),
              winston.format.timestamp(),
              withRequestContext(),
              winston.format.printf((info) => {
                const message = typeof info.message === 'string' ? info.message : `\n${JSON.stringify(info.message)}`;
                const requestId = typeof info.requestId === 'string' ? ` [${info.requestId}]` : '';
                return `\x1B[32m[Winston] -\x1B[39m ${String(info.timestamp)} [${info.level}]${requestId}: ${message}`;
              })
            ),
          }),
        ]
      : [
          new winston.transports.Console({
            level: 'info',
            format: winston.format.combine(
              winston.format.timestamp(),
              withRequestContext(),
              winston.format.printf((info) => JSON.stringify(toLogLine(info)))
            ),
          }),
        ],
});
