import { HttpException, HttpStatus } from '@nestjs/common';

import { AuthenticationService } from './authentication.service';
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

const user = { id: 1, name: 'Jane', email: 'jane@example.com', password: 'stored-hash', isState: true };

const authUser = (auth: AuthenticatedUser['auth']) => ({ ...user, auth }) as unknown as AuthenticatedUser;
const nowSeconds = () => Math.floor(Date.now() / 1000);

describe('AuthenticationService', () => {
  const userService = {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    updatePassword: vi.fn(),
    setChosenPassword: vi.fn(),
    removeSensitiveData: vi.fn((u: object) => ({ ...u, password: undefined })),
    assertNotLocked: vi.fn(),
    registerFailedLogin: vi.fn(),
    resetLoginLock: vi.fn(),
  };
  const codeSmsService = { createCode: vi.fn(), verifyCode: vi.fn(), deleteCodes: vi.fn() };
  const base64Service = { decodeBase64: vi.fn((v: string) => v), encodeBase64: vi.fn((v: string) => v) };
  const argonService = {
    comparePasswords: vi.fn(),
    hashPassword: vi.fn().mockResolvedValue('new-hash'),
    needsRehash: vi.fn().mockReturnValue(false),
    verifyDummy: vi.fn(),
  };
  const jsonWebTokenService = { getJwtToken: vi.fn().mockReturnValue('access-token') };
  const emailQueueService = { enqueue: vi.fn() };
  const refreshTokenService = {
    issue: vi.fn().mockResolvedValue({ id: 1, refreshToken: 'refresh-token' }),
    rotate: vi.fn(),
    revoke: vi.fn(),
    revokeAllForUser: vi.fn(),
  };

  // Two-step verification is off in these unit tests; its gate is covered by authentication-mfa.integration.spec.ts.
  const mfaChallengeService = {
    issue: vi.fn(),
    find: vi.fn(),
    consume: vi.fn(),
    registerFailure: vi.fn(),
    reserveAttempt: vi.fn(),
  };
  const userMfaService = { isEnrolled: vi.fn().mockResolvedValue(false), verifySecondFactor: vi.fn() };
  const environmentService = { getBoolean: vi.fn().mockReturnValue(false) };
  const recoveryTicketService = {
    newTicket: vi.fn().mockReturnValue('new-ticket'),
    store: vi.fn(),
    startAttempt: vi.fn(),
    registerFailure: vi.fn(),
    clearFailures: vi.fn(),
    consume: vi.fn(),
  };

  const service = new AuthenticationService(
    userService as never,
    codeSmsService as never,
    base64Service,
    argonService as never,
    jsonWebTokenService as never,
    emailQueueService as never,
    refreshTokenService as never,
    mfaChallengeService as never,
    userMfaService as never,
    environmentService as never,
    recoveryTicketService as never
  );

  beforeEach(() => {
    vi.clearAllMocks();
    argonService.needsRehash.mockReturnValue(false);
    argonService.hashPassword.mockResolvedValue('new-hash');
    jsonWebTokenService.getJwtToken.mockReturnValue('access-token');
    refreshTokenService.issue.mockResolvedValue({ id: 1, refreshToken: 'refresh-token' });
  });

  describe('getRandomCode', () => {
    it('returns 6 digits', () => {
      for (let i = 0; i < 50; i++) expect(service.getRandomCode()).toMatch(/^\d{6}$/);
    });
  });

  describe('login', () => {
    it('spends the same hashing work on an unknown email and answers false (AC8)', async () => {
      userService.findByEmail.mockResolvedValue(null);

      await expect(service.login('nobody@example.com', 'pw')).resolves.toBe(false);
      expect(argonService.verifyDummy).toHaveBeenCalledWith('pw');
      expect(argonService.comparePasswords).not.toHaveBeenCalled();
    });

    it('answers the same false for a wrong password and registers the failure', async () => {
      userService.findByEmail.mockResolvedValue(user);
      argonService.comparePasswords.mockResolvedValue(false);

      await expect(service.login(user.email, 'wrong')).resolves.toBe(false);
      expect(userService.registerFailedLogin).toHaveBeenCalledWith(1);
      expect(refreshTokenService.issue).not.toHaveBeenCalled();
    });

    it('checks the lockout before comparing the password', async () => {
      userService.findByEmail.mockResolvedValue(user);
      userService.assertNotLocked.mockImplementationOnce(() => {
        throw new HttpException('GLOBAL-003', 429);
      });

      await expect(service.login(user.email, 'pw')).rejects.toThrow(HttpException);
      expect(argonService.comparePasswords).not.toHaveBeenCalled();
    });

    it('returns a session with access and refresh tokens and clears the lockout', async () => {
      userService.findByEmail.mockResolvedValue(user);
      argonService.comparePasswords.mockResolvedValue(true);

      const session = await service.login(user.email, 'pw');

      expect(session).toMatchObject({ token: 'access-token', refreshToken: 'refresh-token' });
      expect(jsonWebTokenService.getJwtToken).toHaveBeenCalledWith({ id: 1 }, 'pwd');
      expect(userService.resetLoginLock).toHaveBeenCalledWith(1);
      expect(argonService.hashPassword).not.toHaveBeenCalled();
    });

    it('upgrades a weaker hash on a successful login (AC7)', async () => {
      userService.findByEmail.mockResolvedValue(user);
      argonService.comparePasswords.mockResolvedValue(true);
      argonService.needsRehash.mockReturnValue(true);

      await service.login(user.email, 'pw');

      expect(userService.updatePassword).toHaveBeenCalledWith(1, 'new-hash');
      expect(userService.setChosenPassword).not.toHaveBeenCalled();
    });
  });

  describe('validateEmail', () => {
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    it('answers the ticket at once and then sends the code and stores the ticket for an active account', async () => {
      userService.findByEmail.mockResolvedValue(user);

      expect(service.validateEmail('user@example.com')).toEqual({ credential: 'new-ticket' });
      await vi.waitFor(() => expect(emailQueueService.enqueue).toHaveBeenCalledTimes(1));
      expect(codeSmsService.createCode).toHaveBeenCalledWith(1, expect.any(String));
      expect(recoveryTicketService.store).toHaveBeenCalledWith('new-ticket', 1);
    });

    it('answers the same and sends and stores nothing for an unknown email', async () => {
      userService.findByEmail.mockResolvedValue(null);

      expect(service.validateEmail('nobody@example.com')).toEqual({ credential: 'new-ticket' });
      await settle();
      expect(codeSmsService.createCode).not.toHaveBeenCalled();
      expect(emailQueueService.enqueue).not.toHaveBeenCalled();
      expect(recoveryTicketService.store).not.toHaveBeenCalled();
    });

    it('answers the same and sends and stores nothing for a disabled account', async () => {
      userService.findByEmail.mockResolvedValue({ ...user, isState: false });

      expect(service.validateEmail('disabled@example.com')).toEqual({ credential: 'new-ticket' });
      await settle();
      expect(emailQueueService.enqueue).not.toHaveBeenCalled();
      expect(recoveryTicketService.store).not.toHaveBeenCalled();
    });

    it('still answers when the lookup fails afterwards', async () => {
      userService.findByEmail.mockRejectedValue(new Error('database down'));

      expect(service.validateEmail('user@example.com')).toEqual({ credential: 'new-ticket' });
      await settle();
      expect(emailQueueService.enqueue).not.toHaveBeenCalled();
    });
  });

  describe('verifyCode', () => {
    it('opens an otp session when the code is right and consumes the ticket and the code', async () => {
      recoveryTicketService.startAttempt.mockResolvedValue(1);
      recoveryTicketService.consume.mockResolvedValue(true);
      userService.findById.mockResolvedValue(user);
      codeSmsService.verifyCode.mockResolvedValue(true);

      await expect(service.verifyCode('ticket', '123456')).resolves.toMatchObject({ refreshToken: 'refresh-token' });
      expect(jsonWebTokenService.getJwtToken).toHaveBeenCalledWith({ id: 1 }, 'otp');
      expect(codeSmsService.deleteCodes).toHaveBeenCalledWith(1);
      expect(recoveryTicketService.consume).toHaveBeenCalledWith('ticket');
      expect(recoveryTicketService.clearFailures).toHaveBeenCalledWith(1);
    });

    it('answers false for an unknown, expired or decoy ticket without touching the code', async () => {
      recoveryTicketService.startAttempt.mockResolvedValue(null);

      await expect(service.verifyCode('unknown-ticket', '123456')).resolves.toBe(false);
      expect(codeSmsService.verifyCode).not.toHaveBeenCalled();
    });

    it('counts a wrong code against the ticket', async () => {
      recoveryTicketService.startAttempt.mockResolvedValue(1);
      userService.findById.mockResolvedValue(user);
      codeSmsService.verifyCode.mockResolvedValue(false);

      await expect(service.verifyCode('ticket', '000000')).resolves.toBe(false);
      expect(recoveryTicketService.registerFailure).toHaveBeenCalledWith('ticket', 1);
      expect(recoveryTicketService.consume).not.toHaveBeenCalled();
    });

    it('lets only one of two simultaneous right codes through', async () => {
      recoveryTicketService.startAttempt.mockResolvedValue(1);
      recoveryTicketService.consume.mockResolvedValue(false);
      userService.findById.mockResolvedValue(user);
      codeSmsService.verifyCode.mockResolvedValue(true);

      await expect(service.verifyCode('ticket', '123456')).resolves.toBe(false);
      expect(jsonWebTokenService.getJwtToken).not.toHaveBeenCalled();
    });

    it('rejects a missing credential-identifier header', async () => {
      await expect(service.verifyCode(undefined, '123456')).rejects.toBeDefined();
    });
  });

  describe('recoverPassword (AC14)', () => {
    it('resets the password with a recent otp session and revokes every refresh token', async () => {
      await expect(
        service.recoverPassword(authUser({ method: 'otp', issuedAt: nowSeconds() - 60 }), 'new')
      ).resolves.toBe(true);

      expect(userService.setChosenPassword).toHaveBeenCalledWith(1, 'new-hash');
      expect(refreshTokenService.revokeAllForUser).toHaveBeenCalledWith(1);
    });

    it.each([
      ['a password session', { method: 'pwd' as const, issuedAt: nowSeconds() }],
      ['a refreshed session', { method: 'refresh' as const, issuedAt: nowSeconds() }],
      ['an old otp session', { method: 'otp' as const, issuedAt: nowSeconds() - 10 * 60 }],
      ['a session without method', { issuedAt: nowSeconds() }],
    ])('rejects %s', async (_name, auth) => {
      await expect(service.recoverPassword(authUser(auth), 'new')).rejects.toMatchObject({
        code: 'AUTH-004',
        status: HttpStatus.UNAUTHORIZED,
      });
      expect(userService.updatePassword).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('uses the account of the token, checks the old password and revokes the sessions (AC5)', async () => {
      argonService.comparePasswords.mockResolvedValue(true);

      await expect(service.changePassword(authUser({ method: 'pwd' }), 'new', 'old')).resolves.toBe(true);
      expect(argonService.comparePasswords).toHaveBeenCalledWith('old', 'stored-hash');
      expect(refreshTokenService.revokeAllForUser).toHaveBeenCalledWith(1);
    });

    it('counts a wrong old password as a failed attempt', async () => {
      argonService.comparePasswords.mockResolvedValue(false);

      await expect(service.changePassword(authUser({ method: 'pwd' }), 'new', 'wrong')).resolves.toBe(false);
      expect(userService.registerFailedLogin).toHaveBeenCalledWith(1);
      expect(userService.updatePassword).not.toHaveBeenCalled();
    });
  });

  describe('refresh and logout', () => {
    it('returns a new pair and marks the access token as refreshed', async () => {
      refreshTokenService.rotate.mockResolvedValue({ userId: 1, refreshToken: 'next-refresh' });
      userService.findById.mockResolvedValue(user);

      await expect(service.refresh('old')).resolves.toEqual({ token: 'access-token', refreshToken: 'next-refresh' });
      expect(jsonWebTokenService.getJwtToken).toHaveBeenCalledWith({ id: 1 }, 'refresh');
    });

    it('revokes everything when the user was disabled', async () => {
      refreshTokenService.rotate.mockResolvedValue({ userId: 1, refreshToken: 'next-refresh' });
      userService.findById.mockResolvedValue({ ...user, isState: false });

      await expect(service.refresh('old')).rejects.toMatchObject({
        code: 'AUTH-002',
        status: HttpStatus.UNAUTHORIZED,
      });
      expect(refreshTokenService.revokeAllForUser).toHaveBeenCalledWith(1);
    });

    it('logout revokes the token of the authenticated user', async () => {
      await expect(service.logout(authUser({ method: 'pwd' }), 'refresh-token')).resolves.toBe(true);
      expect(refreshTokenService.revoke).toHaveBeenCalledWith('refresh-token', 1);
    });
  });
});
