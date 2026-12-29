import { assetRevisionSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const POST = plannerRoute<{ id: string; assetId: string }>(async ({ request, params, service, user }) => {
  const { revision } = await readBody(request, assetRevisionSchema);
  return service.approveAsset(user, params.id, params.assetId, revision);
});
