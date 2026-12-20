// libraries
import { HttpStatus } from '@nestjs/common';

// exceptions
import { ErrorEntry } from '../../../common/exceptions/app.exception';

// An error an endpoint can answer: the status it is thrown with and its catalog entry.
export interface ApiErrorDoc {
  status: HttpStatus;
  entry: ErrorEntry;
}
