import { plannerRoute } from '@/lib/http/route';

export const GET = plannerRoute<{ id: string }>(({ params, service }) => service.get(params.id));
