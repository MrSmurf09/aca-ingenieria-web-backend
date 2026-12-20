// libraries
import { ThrottlerModuleOptions } from '@nestjs/throttler';

// constants
import * as CONSTANTS_GLOBAL_ERROR from '../constants/global/error.json';
import { THROTTLE_DEFAULT } from '../constants/global/throttle.constants';

// utils
import { accountTracker } from '../utils/throttle-tracker';

// `default` is keyed by client IP; `account` by IP + targeted account (see throttle-tracker.ts).
export const throttlerOptions: ThrottlerModuleOptions = {
  throttlers: [
    { name: 'default', ...THROTTLE_DEFAULT.default },
    { name: 'account', ...THROTTLE_DEFAULT.account, getTracker: (req) => accountTracker(req) },
  ],
  errorMessage: CONSTANTS_GLOBAL_ERROR.tooManyAttempts.messages.en,
};
