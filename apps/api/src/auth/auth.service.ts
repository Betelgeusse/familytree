import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import type { Env } from '../config/env.js';
import type { User } from '../generated/prisma/client.js';
import { SESSION_COOKIE, SESSION_DAYS, sessionCookieOptions, type SessionPayload } from './session.js';

export interface MeDto {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get secureCookies(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) === 'production';
  }

  get devLoginEnabled(): boolean {
    return this.config.get('DEV_LOGIN', { infer: true }) && this.config.get('NODE_ENV', { infer: true }) !== 'production';
  }

  async startSession(res: Response, user: User): Promise<void> {
    const payload: SessionPayload = { sub: user.id };
    const token = await this.jwt.signAsync(payload, { expiresIn: `${SESSION_DAYS}d` });
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(this.secureCookies));
  }

  endSession(res: Response): void {
    const { maxAge: _, ...opts } = sessionCookieOptions(this.secureCookies);
    res.clearCookie(SESSION_COOKIE, opts);
  }

  toMe(user: User): MeDto {
    return { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl };
  }
}
