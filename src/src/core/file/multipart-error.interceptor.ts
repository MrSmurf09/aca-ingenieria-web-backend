// libraries
import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { catchError, Observable, throwError } from 'rxjs';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// constants
import * as CONSTANTS_FILE_ERROR from '../../repositories/file/constants/file.errors.json';

// Multer reports an oversized file as Nest's own 413; this turns it into the catalog error (FILE-001) so the client
// gets a code and a translated message. It must be listed before FileInterceptor: the first interceptor wraps the rest.
@Injectable()
export class MultipartErrorInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? new AppException(CONSTANTS_FILE_ERROR.tooLarge, HttpStatus.PAYLOAD_TOO_LARGE)
              : error
          )
        )
      );
  }
}
