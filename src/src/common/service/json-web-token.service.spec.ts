import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as jwt from 'jsonwebtoken';

import { JsonWebTokenService } from './json-web-token.service';
import { JWT_ALGORITHM, JWT_ALGORITHMS } from '../constants/services/auth-token.constants';

const SECRET = 'a-secret-key-with-at-least-32-characters!';
const TTL = 900;

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('JsonWebTokenService', () => {
  let service: JsonWebTokenService;
  let jwtService: JwtService;

  beforeEach(() => {
    jwtService = new JwtService({
      secret: SECRET,
      signOptions: { algorithm: JWT_ALGORITHM, expiresIn: TTL },
      verifyOptions: { algorithms: JWT_ALGORITHMS, maxAge: TTL },
    });
    service = new JsonWebTokenService(jwtService);
  });

  it('signs an HS256 token that expires in at most 15 minutes and carries the auth method', () => {
    const token = service.getJwtToken({ id: 7 }, 'otp');
    const { header, payload } = jwt.decode(token, { complete: true }) as unknown as {
      header: { alg: string };
      payload: { id: number; amr: string; iat: number; exp: number };
    };

    expect(header.alg).toBe('HS256');
    expect(payload).toMatchObject({ id: 7, amr: 'otp' });
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(900);
  });

  it('accepts a token it just signed', () => {
    expect(service.verifyToken(service.getJwtToken({ id: 7 }))).toMatchObject({ id: 7, amr: 'pwd' });
  });

  it('rejects an unsigned token (alg=none)', () => {
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ id: 1, exp: Math.floor(Date.now() / 1000) + 600 })}.`;
    expect(() => service.verifyToken(none)).toThrow(UnauthorizedException);
  });

  it.each(['HS384', 'HS512'] as const)('rejects a token signed with %s', (algorithm) => {
    const token = jwt.sign({ id: 1 }, SECRET, { algorithm, expiresIn: 600 });
    expect(() => service.verifyToken(token)).toThrow(UnauthorizedException);
  });

  it('rejects an expired token', () => {
    const token = jwt.sign({ id: 1 }, SECRET, { algorithm: 'HS256', expiresIn: -10 });
    expect(() => service.verifyToken(token)).toThrow(UnauthorizedException);
  });

  it('rejects a legacy token without exp once it is older than maxAge', () => {
    const issuedAt = Math.floor(Date.now() / 1000) - 3600;
    const legacy = jwt.sign({ id: 1, iat: issuedAt }, SECRET, { algorithm: 'HS256' });
    expect(() => service.verifyToken(legacy)).toThrow(UnauthorizedException);
  });

  it('never issues a token without exp', () => {
    expect(jwt.decode(service.getJwtToken({ id: 1 }))).toHaveProperty('exp');
  });

  it('rejects a token signed with another secret', () => {
    const token = jwt.sign({ id: 1 }, 'another-secret-another-secret-another', { algorithm: 'HS256', expiresIn: 600 });
    expect(() => service.verifyToken(token)).toThrow(UnauthorizedException);
  });
});
