import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, SESSION_SECONDS, createSessionToken } from '@/lib/auth/session';
import { USERS } from '@/lib/auth/users';
import { errors } from '@/lib/domain/errors';
import { signInSchema } from '@/lib/domain/schemas';
import { readBody, respond } from '@/lib/http/route';

/** Demo sign-in: pick a fictional user. This is the only route open to every role. */
export function POST(request: NextRequest) {
  return respond(async () => {
    const { userId } = await readBody(request, signInSchema);
    const user = USERS.find((u) => u.id === userId);
    if (!user) throw errors.invalid('Unknown user.');
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE, createSessionToken(user.id), {
      httpOnly: true,
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
      path: '/',
      maxAge: SESSION_SECONDS,
    });
    return response;
  });
}
