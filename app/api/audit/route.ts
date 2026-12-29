import { plannerRoute } from '@/lib/http/route';

export const GET = plannerRoute(({ request, service }) =>
  service.listAudit({ campaignId: request.nextUrl.searchParams.get('campaignId') ?? undefined }),
);
