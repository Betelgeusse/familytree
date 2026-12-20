import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-google-oauth20';
import type { Env } from '../config/env.js';
import type { User } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    config: ConfigService<Env, true>,
    private readonly users: UsersService,
  ) {
    super({
      // Si no hay credenciales, GoogleAuthGuard responde 503 antes de llegar aquí.
      clientID: config.get('GOOGLE_CLIENT_ID', { infer: true }) || 'not-configured',
      clientSecret: config.get('GOOGLE_CLIENT_SECRET', { infer: true }) || 'not-configured',
      callbackURL: `${config.get('API_URL', { infer: true })}/api/auth/google/callback`,
      scope: ['openid', 'email', 'profile'],
    });
  }

  async validate(_accessToken: string, _refreshToken: string, profile: Profile): Promise<User> {
    const email = profile.emails?.find((e) => e.verified)?.value ?? profile.emails?.[0]?.value ?? '';
    return this.users.upsertFromIdentity({
      googleSub: profile.id,
      email,
      name: profile.displayName || email,
      avatarUrl: profile.photos?.[0]?.value ?? null,
    });
  }
}
