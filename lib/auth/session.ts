import { createHmac, timingSafeEqual } from 'node:crypto';
import { errors } from '@/lib/domain/errors';
import type { User } from '@/lib/domain/types';
import { USERS } from './users';

/**
 * The session is a signed cookie: "<userId>.<expiry>.<signature>".
 * It carries no role. The role is looked up here on every request, so it cannot be
 * edited in the browser, and a forged user id fails the signature check.
 */
export const SESSION_COOKIE = 'edmo_session';
export const SESSION_SECONDS = 60 * 60 * 24 * 7;

export function createSessionToken(userId: string, now = Date.now()): string {
  const payload = `${userId}.${now + SESSION_SECONDS * 1000}`;
  return `${payload}.${sign(payload)}`;
}

export function readSessionToken(token: string | undefined, now = Date.now()): User | null {
  const [userId, expiry, signature, ...rest] = token?.split('.') ?? [];
  if (!userId || !expiry || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(`${userId}.${expiry}`));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  if (Number(expiry) < now) return null;
  return USERS.find((user) => user.id === userId) ?? null;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === 'production') {
    throw errors.misconfigured('SESSION_SECRET must be set to at least 16 characters in production.');
  }
  return 'development-only-secret';
}
