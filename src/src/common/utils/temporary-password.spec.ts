// utils
import { TEMPORARY_PASSWORD_LENGTH, generateTemporaryPassword } from './temporary-password';

describe('generateTemporaryPassword', () => {
  it('has the fixed length and one character of every class, every time', () => {
    for (let i = 0; i < 200; i++) {
      const password = generateTemporaryPassword();

      expect(password).toHaveLength(TEMPORARY_PASSWORD_LENGTH);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/\d/);
      expect(password).toMatch(/[^A-Za-z0-9]/);
    }
  });

  it('never repeats (a 16 character random value)', () => {
    const passwords = new Set(Array.from({ length: 500 }, () => generateTemporaryPassword()));

    expect(passwords.size).toBe(500);
  });

  it('avoids the characters people misread (0 O 1 l I)', () => {
    for (let i = 0; i < 200; i++) expect(generateTemporaryPassword()).not.toMatch(/[0O1lI]/);
  });

  it('takes its randomness from the injected source (deterministic for tests)', () => {
    const calls: number[] = [];
    const random = (max: number) => {
      calls.push(max);
      return 0;
    };

    expect(generateTemporaryPassword(random)).toBe(generateTemporaryPassword(() => 0));
    expect(calls.length).toBeGreaterThan(TEMPORARY_PASSWORD_LENGTH);
  });
});
