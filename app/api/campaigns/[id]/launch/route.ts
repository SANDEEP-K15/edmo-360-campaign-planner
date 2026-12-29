import { launchSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

export const POST = plannerRoute<{ id: string }>(async ({ request, params, service, user }) => {
  const { version } = await readBody(request, launchSchema);
  return service.launch(user, params.id, version);
});
