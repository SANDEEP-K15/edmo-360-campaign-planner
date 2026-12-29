import { updateOptionSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const PATCH = plannerRoute<{ id: string; optionId: string }>(async ({ request, params, service, user }) =>
  service.updateOption(user, params.id, params.optionId, await readBody(request, updateOptionSchema)),
);
