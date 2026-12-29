import { cookies } from 'next/headers';
import type { User } from '@/lib/domain/types';
import { SESSION_COOKIE, readSessionToken } from './session';

/** The signed-in user, for server components. API routes read the cookie from the request. */
export async function getCurrentUser(): Promise<User | null> {
  return readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
}
