import { replyTo } from '@/lib/chat/reply';
import { chatSchema } from '@/lib/domain/schemas';
import { plannerRoute, readBody } from '@/lib/http/route';

/** Read-only: chat proposes actions. Confirming one calls the same endpoint as the main UI. */
export const POST = plannerRoute(async ({ request, service }) => {
  const { message, campaignId } = await readBody(request, chatSchema);
  const campaign = campaignId ? await service.get(campaignId) : null;
  return replyTo(message, campaign, new Date());
});
