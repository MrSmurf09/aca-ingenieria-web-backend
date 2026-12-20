// types
import { UserSeedItem } from './user.types';

// Local development only. The password is plain text here and hashed by the runner.
// Override it with SEED_USER_PASSWORD.
const DEFAULT_PASSWORD = process.env.SEED_USER_PASSWORD || 'Password2026*';

export const userLocalSeed: UserSeedItem[] = [
  {
    name: 'Admin Uno',
    nickName: 'admin.uno',
    email: 'admin.uno@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'admin',
  },
  {
    name: 'Member Uno',
    nickName: 'member.uno',
    email: 'member.uno@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'member',
  },
  {
    name: 'Member Dos',
    nickName: 'member.dos',
    email: 'member.dos@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'member',
  },
  {
    name: 'Admin Dos',
    nickName: 'admin.dos',
    email: 'admin.dos@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'admin',
  },
  {
    name: 'Member Tres',
    nickName: 'member.tres',
    email: 'member.tres@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'member',
  },
  {
    name: 'Portería Uno',
    nickName: 'porteria',
    email: 'porteria@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'porter',
  },
  {
    name: 'Residente Uno',
    nickName: 'residente.uno',
    email: 'residente.uno@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'resident',
  },
  {
    name: 'Residente Dos',
    nickName: 'residente.dos',
    email: 'residente.dos@example.com',
    password: DEFAULT_PASSWORD,
    roleKey: 'resident',
  },
];

// Filler accounts so the paged users list (10 per page) has several pages to check by hand: Usuario Ejemplo 1..N.
// Every fifth one is an admin, to try the role filter. Local development only.
const EXAMPLE_USERS_COUNT = 20;
const EXAMPLE_ADMIN_EVERY = 5;

userLocalSeed.push(
  ...Array.from({ length: EXAMPLE_USERS_COUNT }, (_, index): UserSeedItem => {
    const number = index + 1;
    return {
      name: `Usuario Ejemplo ${number}`,
      nickName: `usuario.ejemplo${number}`,
      email: `usuario.ejemplo${number}@example.com`,
      password: DEFAULT_PASSWORD,
      roleKey: number % EXAMPLE_ADMIN_EVERY === 0 ? 'admin' : 'member',
    };
  })
);
