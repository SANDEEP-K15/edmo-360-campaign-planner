'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { BriefForm } from './brief-form';

export function NewCampaign() {
  const router = useRouter();
  return (
    <BriefForm
      submitLabel="Get recommendations"
      onSubmit={async (brief) => {
        const campaign = await api.createCampaign(brief);
        router.push(`/campaigns/${campaign.id}`);
      }}
    />
  );
}
