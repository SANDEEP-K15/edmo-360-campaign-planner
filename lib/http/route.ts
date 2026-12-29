import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { SESSION_COOKIE, readSessionToken } from '@/lib/auth/session';
import { canUsePlanner } from '@/lib/auth/users';
import { errors, isAppError } from '@/lib/domain/errors';
import type { User } from '@/lib/domain/types';
import type { CampaignService } from '@/lib/services/campaign-service';
import { getCampaignService } from '@/lib/services/container';

type RouteContext<P> = { params: Promise<P> };

interface PlannerArgs<P> {
  request: NextRequest;
  params: P;
  user: User;
  service: CampaignService;
}

/**
 * Wraps every planner endpoint. The role check runs first, before the body is parsed or
 * any data is loaded, so a blocked user learns nothing, not even whether an id exists.
 * tests/api-access.test.ts finds every route file and fails if one is left unwrapped.
 */
export function plannerRoute<P = Record<string, never>>(handler: (args: PlannerArgs<P>) => Promise<unknown>, status = 200) {
  return (request: NextRequest, context: RouteContext<P>) =>
    respond(async () => {
      const user = readSessionToken(request.cookies.get(SESSION_COOKIE)?.value);
      if (!user) throw errors.unauthenticated();
      if (!canUsePlanner(user)) throw errors.forbidden();
      const result = await handler({ request, params: await context.params, user, service: getCampaignService() });
      return NextResponse.json(result, { status });
    });
}

/** Runs a handler and turns anything it throws into a consistent JSON error. */
export async function respond(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (error) {
    if (isAppError(error)) {
      const { code, message, details } = error;
      return NextResponse.json({ error: { code, message, details } }, { status: error.status });
    }
    console.error('Unexpected error:', error);
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } }, { status: 500 });
  }
}

/** Parses and validates a JSON body. Fails with a 400 that lists the problem per field. */
export async function readBody<T extends z.ZodType>(request: NextRequest, schema: T): Promise<z.infer<T>> {
  const body = await request.json().catch(() => {
    throw errors.invalid('The request body must be JSON.');
  });
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const message = result.error.issues[0]?.message ?? 'The request is not valid.';
  throw errors.invalid(message, z.flattenError(result.error));
}
