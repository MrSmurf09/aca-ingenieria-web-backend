// libraries
import { createHash, timingSafeEqual } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Session, SessionData } from 'express-session';

type DocumentationSession = Session &
  Partial<SessionData> & {
    authenticated?: boolean;
    expireAt?: number;
  };

interface DocumentationLoginBody {
  username?: string;
  password?: string;
}

// Constant-time comparison. Hashing first gives both buffers the same length, which timingSafeEqual requires.
function isSameSecret(received: unknown, expected: string): boolean {
  if (typeof received !== 'string' || received.length === 0) return false;
  const receivedHash = createHash('sha256').update(received).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(receivedHash, expectedHash);
}

@Injectable()
export class DocumentationSessionMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: () => void): void {
    const session = (req as unknown as { session?: DocumentationSession }).session;

    if (!session) {
      res.status(500).send('La sesión no esta configurada');
      return;
    }

    if (session.authenticated && (session.expireAt ?? 0) > Date.now()) {
      next();
      return;
    }

    if (req.method === 'POST') {
      const expectedUser = process.env.SWAGGER_USER;
      const expectedPassword = process.env.SWAGGER_PASSWORD;

      // Fail closed: without configured credentials nobody can log in (undefined must never match undefined).
      if (!expectedUser || !expectedPassword) {
        res.status(503).send('Documentation login is not configured.');
        return;
      }

      const { username, password } = (req.body ?? {}) as DocumentationLoginBody;
      if (!isSameSecret(username, expectedUser) || !isSameSecret(password, expectedPassword)) {
        res.status(401).send('Credenciales inválidas.');
        return;
      }

      // A new session id after login prevents session fixation.
      session.regenerate((error?: unknown) => {
        if (error) {
          res.status(500).send('La sesión no pudo iniciarse.');
          return;
        }
        const freshSession = (req as unknown as { session: DocumentationSession }).session;
        freshSession.authenticated = true;
        freshSession.expireAt = Date.now() + 12 * 60 * 60 * 1000;
        res.redirect(req.originalUrl);
      });
      return;
    }

    res.send(`
      <html>
        <head>
          <title>Documentación Base</title>
        </head>
        <body style="font-family: Arial, sans-serif; display:flex; height:100vh; align-items:center; justify-content:center; background-color:#f4f6f8; margin:0;">
          <form method="POST" 
                style="background-color:#fff; border:1px solid #ddd; padding:40px 50px; border-radius:12px; box-shadow:0 4px 15px rgba(0,0,0,0.1); width:300px; text-align:center;">
            <h2 style="margin-bottom:30px; font-size:22px; color:#222;">Documentación Base</h2>

            <div style="text-align:left; margin-bottom:20px;">
              <label style="font-weight:bold; color:#333;">Usuario:</label><br/>
              <input type="text" name="username" required
                     style="width:100%; padding:10px; margin-top:6px; border:1px solid #ccc; border-radius:6px; font-size:14px; box-sizing:border-box;"/>
            </div>

            <div style="text-align:left; margin-bottom:25px;">
              <label style="font-weight:bold; color:#333;">Contraseña:</label><br/>
              <input type="password" name="password" required
                     style="width:100%; padding:10px; margin-top:6px; border:1px solid #ccc; border-radius:6px; font-size:14px; box-sizing:border-box;"/>
            </div>

            <button type="submit"
                    style="background-color:#007BFF; color:white; border:none; padding:10px 20px; border-radius:6px; cursor:pointer; font-size:15px; width:100%; transition:background-color 0.3s;">
              Ingresar
            </button>
          </form>
        </body>
      </html>
    `);
  }
}
