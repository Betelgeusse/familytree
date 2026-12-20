import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Me {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface AuthProviders {
  google: boolean;
  dev: boolean;
}

/** Sesión del usuario. La cookie es httpOnly: el frontend solo pregunta al API quién es. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly _me = signal<Me | null | undefined>(undefined);

  /** `undefined` mientras no se sabe; `null` sin sesión. */
  readonly me = this._me.asReadonly();
  readonly isLoggedIn = computed(() => !!this._me());

  async load(): Promise<Me | null> {
    if (this._me() !== undefined) return this._me()!;
    try {
      this._me.set(await firstValueFrom(this.http.get<Me>('/api/auth/me')));
    } catch (e) {
      if (!(e instanceof HttpErrorResponse) || e.status !== 401) console.error(e);
      this._me.set(null);
    }
    return this._me()!;
  }

  providers(): Promise<AuthProviders> {
    return firstValueFrom(this.http.get<AuthProviders>('/api/auth/providers'));
  }

  googleUrl(returnTo = '/'): string {
    return `/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  }

  async devLogin(email: string, name: string): Promise<void> {
    this._me.set(await firstValueFrom(this.http.post<Me>('/api/auth/dev-login', { email, name })));
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post('/api/auth/logout', {}));
    this._me.set(null);
  }
}
