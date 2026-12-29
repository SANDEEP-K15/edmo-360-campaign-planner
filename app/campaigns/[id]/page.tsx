import { notFound } from 'next/navigation';
import { CampaignWorkspace } from '@/components/campaign-workspace';
import { plannerPage } from '@/components/planner-gate';
import { isAppError } from '@/lib/domain/errors';

export default async function CampaignPage({ params }: PageProps<'/campaigns/[id]'>) {
  const { id } = await params;
  return plannerPage(async (service) => {
    const campaign = await service.get(id).catch((error: unknown) => {
      if (isAppError(error) && error.status === 404) notFound();
      throw error;
    });
    return <CampaignWorkspace key={id} initial={campaign} />;
  });
}
