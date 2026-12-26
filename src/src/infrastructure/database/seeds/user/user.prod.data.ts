// types
import { UserSeedItem } from './user.types';

const MIN_PASSWORD_LENGTH = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Production has no fixed users. The first administrator comes from the environment, so the password is never in the
// repository: set FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD (and optionally FIRST_ADMIN_NAME) before the first start.
// With neither set nothing is created. The user seed runs once (SEEDERS_ACTIVE turns itself off), so remove the
// password from the environment file afterwards.
export function buildFirstAdminSeed(env: NodeJS.ProcessEnv): UserSeedItem[] {
  const email = env.FIRST_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.FIRST_ADMIN_PASSWORD;

  if (!email && !password) return [];

  if (!email || !password) {
    throw new Error('[seed] FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD must be set together.');
  }
  if (!EMAIL_PATTERN.test(email)) {
    throw new Error('[seed] FIRST_ADMIN_EMAIL is not a valid email address.');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`[seed] FIRST_ADMIN_PASSWORD must have at least ${MIN_PASSWORD_LENGTH} characters.`);
  }

  return [
    {
      name: env.FIRST_ADMIN_NAME?.trim() || 'Administrator',
      nickName: email.split('@')[0],
      email,
      password,
      roleKey: 'admin',
    },
  ];
}

export const userProdSeed: UserSeedItem[] = buildFirstAdminSeed(process.env);
