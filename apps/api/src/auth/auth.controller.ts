import { Body, Controller, Get, HttpCode, NotFoundException, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Env } from '../config/env.js';
import type { User } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';
import { AuthService, type MeDto } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { GoogleAuthGuard, decodeState } from './google-auth.guard.js';
import { Public } from './public.decorator.js';
import { OAUTH_NONCE_COOKIE } from './session.js';

const devLoginSchema = z.object({
  email: z.email(),
  name: z.string().trim().min(1).max(100),
});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Inicia el login con Google. `?returnTo=/ruta` vuelve ahí al terminar. */
  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  google(): void {
    // Passport redirige a Google.
  }

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Req() req: Request, @Res() res: Response): Promise<void> {
    const web = this.config.get('WEB_URL', { infer: true });
    const state = decodeState(req.query.state);
    const nonce = req.cookies?.[OAUTH_NONCE_COOKIE];
    res.clearCookie(OAUTH_NONCE_COOKIE, { path: '/' });
    if (!state || !nonce || state.n !== nonce) {
      res.redirect(`${web}/login?error=state`);
      return;
    }
    await this.auth.startSession(res, req.user as User);
    res.redirect(`${web}${state.r}`);
  }

  /** Qué métodos de login están disponibles (para que el frontend muestre los botones correctos). */
  @Public()
  @Get('providers')
  providers(): { google: boolean; dev: boolean } {
    return {
      google: !!this.config.get('GOOGLE_CLIENT_ID', { infer: true }),
      dev: this.auth.devLoginEnabled,
    };
  }

  /** Solo desarrollo (DEV_LOGIN=true y NODE_ENV≠production): entrar sin Google. */
  @Public()
  @Post('dev-login')
  @HttpCode(200)
  async devLogin(@Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<MeDto> {
    if (!this.auth.devLoginEnabled) throw new NotFoundException();
    const { email, name } = devLoginSchema.parse(body);
    const user = await this.users.upsertFromIdentity({ googleSub: `dev:${email.toLowerCase()}`, email, name });
    await this.auth.startSession(res, user);
    return this.auth.toMe(user);
  }

  @Get('me')
  me(@CurrentUser() user: User): MeDto {
    return this.auth.toMe(user);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    this.auth.endSession(res);
  }
}
