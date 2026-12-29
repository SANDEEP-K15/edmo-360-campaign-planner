import { NewCampaign } from '@/components/new-campaign';
import { plannerPage } from '@/components/planner-gate';
import { Stepper } from '@/components/stepper';

export default function NewCampaignPage() {
  return plannerPage(async () => (
    <>
      <h1 className="mb-6 text-2xl">New campaign</h1>
      <Stepper current="brief" available={['brief']} />
      <NewCampaign />
    </>
  ));
}
