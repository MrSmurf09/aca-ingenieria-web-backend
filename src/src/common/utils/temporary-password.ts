// libraries
import { randomInt } from 'node:crypto';

// The password an administrator hands to a new user. It satisfies the password policy (10+ characters, a digit, an
// uppercase letter, a special character) and leaves out the characters that are easy to misread when copied by hand.
export const TEMPORARY_PASSWORD_LENGTH = 16;

// cspell:disable-next-line (an alphabet, not a word)
const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
// cspell:disable-next-line (an alphabet, not a word)
const LOWERCASE = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SPECIAL = '!@#$%*+-=?';
const ALL = UPPERCASE + LOWERCASE + DIGITS + SPECIAL;

type RandomInt = (maxExclusive: number) => number;

// One character of every class first, the rest from every class, then a Fisher-Yates shuffle so the classes do not
// always sit in the same positions. `random` is injectable only for tests.
export function generateTemporaryPassword(random: RandomInt = (max) => randomInt(max)): string {
  const pick = (alphabet: string): string => alphabet[random(alphabet.length)];
  const characters = [pick(UPPERCASE), pick(LOWERCASE), pick(DIGITS), pick(SPECIAL)];
  while (characters.length < TEMPORARY_PASSWORD_LENGTH) characters.push(pick(ALL));

  for (let i = characters.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [characters[i], characters[j]] = [characters[j], characters[i]];
  }
  return characters.join('');
}
