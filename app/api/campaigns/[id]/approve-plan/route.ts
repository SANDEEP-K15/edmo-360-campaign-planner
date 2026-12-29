import { approvePlanSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

/** Approving a plan drafts every asset, which can take a while with the LLM generator. */
export const maxDuration = 60;

export const POST = plannerRoute<{ id: string }>(async ({ request, params, service, user }) => {
  const { version } = await readBody(request, approvePlanSchema);
  return service.approvePlan(user, params.id, version);
});
