import { briefSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const GET = plannerRoute(({ service }) => service.list());

export const POST = plannerRoute(async ({ request, service, user }) => service.create(user, await readBody(request, briefSchema)), 201);
