import { Injectable, ServiceUnavailableException, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Env } from '../config/env.js';
import { OAUTH_NONCE_COOKIE, safeReturnPath, sessionCookieOptions } from './session.js';

export interface OAuthState {
  /** Nonce que también va en una cookie: protege contra login CSRF. */
  n: string;
  /** Ruta del frontend a la que volver (p. ej. el enlace de invitación). */
  r: string;
}

export function encodeState(state: OAuthState): string {
  return Buffer.from(JSON.stringify(state)).toString('base64url');
}

export function decodeState(raw: unknown): OAuthState | null {
  if (typeof raw !== 'string') return null;
  try {
    const s = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<OAuthState>;
    return typeof s.n === 'string' ? { n: s.n, r: safeReturnPath(s.r) } : null;
  } catch {
    return null;
  }
}

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  constructor(private readonly config: ConfigService<Env, true>) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    if (!this.config.get('GOOGLE_CLIENT_ID', { infer: true }) || !this.config.get('GOOGLE_CLIENT_SECRET', { infer: true })) {
      throw new ServiceUnavailableException('El inicio de sesión con Google no está configurado.');
    }
    return super.canActivate(context);
  }

  override getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.path.endsWith('/callback')) return { session: false };

    const res = context.switchToHttp().getResponse<Response>();
    const nonce = randomBytes(16).toString('base64url');
    const secure = this.config.get('NODE_ENV', { infer: true }) === 'production';
    res.cookie(OAUTH_NONCE_COOKIE, nonce, sessionCookieOptions(secure, 10 * 60 * 1000));
    return {
      session: false,
      prompt: 'select_account',
      state: encodeState({ n: nonce, r: safeReturnPath(req.query.returnTo) }),
    };
  }
}
