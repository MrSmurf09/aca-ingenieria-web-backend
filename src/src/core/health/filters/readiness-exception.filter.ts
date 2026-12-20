// libraries
import { ArgumentsHost, Catch, ExceptionFilter, ServiceUnavailableException } from '@nestjs/common';
import { Response } from 'express';

// /ready answers its own 503 body ({ status, database }), which proxies and Swagger rely on. Scoped to the health
// controller, so it wins over the global error envelope only there.
@Catch(ServiceUnavailableException)
export class ReadinessExceptionFilter implements ExceptionFilter {
  catch(exception: ServiceUnavailableException, host: ArgumentsHost): void {
    host.switchToHttp().getResponse<Response>().status(exception.getStatus()).json(exception.getResponse());
  }
}
