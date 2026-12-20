// libraries
import { SetMetadata } from '@nestjs/common';

export const ALLOW_PENDING_PASSWORD_CHANGE_KEY = 'auth:pending-change:allowed';

// Marks a route that an account with a temporary password may still call: reading its own profile, changing or
// recovering the password, and closing the session. Every other authenticated route is refused until the change.
export const AllowPendingPasswordChange = () => SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE_KEY, true);
