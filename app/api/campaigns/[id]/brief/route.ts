import { briefSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const PUT = plannerRoute<{ id: string }>(async ({ request, params, service, user }) =>
  service.updateBrief(user, params.id, await readBody(request, briefSchema)),
);
