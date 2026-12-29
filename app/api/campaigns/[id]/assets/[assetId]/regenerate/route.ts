import { assetRevisionSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const maxDuration = 60;

export const POST = plannerRoute<{ id: string; assetId: string }>(async ({ request, params, service, user }) => {
  const { revision } = await readBody(request, assetRevisionSchema);
  return service.regenerateAsset(user, params.id, params.assetId, revision);
});
