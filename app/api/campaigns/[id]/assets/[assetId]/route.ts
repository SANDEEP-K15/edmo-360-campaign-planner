import { editAssetSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const PATCH = plannerRoute<{ id: string; assetId: string }>(async ({ request, params, service, user }) => {
  const { revision, content } = await readBody(request, editAssetSchema);
  return service.editAsset(user, params.id, params.assetId, revision, content);
});
