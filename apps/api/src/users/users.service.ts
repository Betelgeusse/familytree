import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { User } from '../generated/prisma/client.js';

export interface IdentityProfile {
  googleSub: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Crea el usuario la primera vez que inicia sesión; después actualiza nombre/foto. */
  upsertFromIdentity(profile: IdentityProfile): Promise<User> {
    const data = { email: profile.email, name: profile.name, avatarUrl: profile.avatarUrl ?? null };
    return this.prisma.user.upsert({
      where: { googleSub: profile.googleSub },
      create: { googleSub: profile.googleSub, ...data },
      update: data,
    });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }
}
