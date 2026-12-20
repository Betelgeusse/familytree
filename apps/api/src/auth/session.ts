import type { CookieOptions } from 'express';

export const SESSION_COOKIE = 'ft_session';
export const OAUTH_NONCE_COOKIE = 'ft_oauth';
export const SESSION_DAYS = 30;

export interface SessionPayload {
  sub: string;
}

export function sessionCookieOptions(secure: boolean, maxAgeMs = SESSION_DAYS * 24 * 3600 * 1000): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: maxAgeMs };
}

/**
 * Solo rutas relativas internas ("/t/abc"): evita redirecciones abiertas a otros sitios.
 */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  return value;
}
