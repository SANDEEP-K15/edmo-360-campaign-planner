'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, api, messageOf } from '@/lib/client/api';
import type { CampaignView } from '@/lib/domain/campaign';
import type { CampaignStatus } from '@/lib/domain/types';
import { BriefForm } from './brief-form';
import { BriefSummary } from './brief-summary';
import { DraftsStep } from './drafts-step';
import { LaunchStep } from './launch-step';
import { PlanStep } from './plan-step';
import { Stepper, type Step } from './stepper';
import { PageHeading } from './ui';

/** Runs a server call, shows its result, and returns an error message or null. */
export type RunTask = (task: () => Promise<CampaignView>) => Promise<string | null>;

const STEPS_BY_STATUS: Record<CampaignStatus, { opensOn: Step; available: Step[] }> = {
  planning: { opensOn: 'plan', available: ['brief', 'plan'] },
  drafting: { opensOn: 'drafts', available: ['brief', 'plan', 'drafts', 'launch'] },
  launched: { opensOn: 'launch', available: ['brief', 'plan', 'drafts', 'launch'] },
};

export function CampaignWorkspace({ initial }: { initial: CampaignView }) {
  const router = useRouter();
  // The page (after a refresh) and our own calls both deliver campaigns. The newest version wins.
  const [latest, setLatest] = useState(initial);
  const campaign = initial.version > latest.version ? initial : latest;
  const accept = (next: CampaignView) => setLatest((current) => (next.version >= current.version ? next : current));

  // A step the user opened applies until the campaign moves on to its next status.
  const [chosen, setChosen] = useState<{ step: Step; status: CampaignStatus } | null>(null);
  const { opensOn, available } = STEPS_BY_STATUS[campaign.status];
  const step = chosen?.status === campaign.status ? chosen.step : opensOn;
  const goTo = (next: Step) => setChosen({ step: next, status: campaign.status });

  const run: RunTask = async (task) => {
    try {
      accept(await task());
      return null;
    } catch (error) {
      if (error instanceof ApiError && (error.code === 'STALE' || error.code === 'WRONG_STAGE' || error.code === 'FORBIDDEN')) router.refresh();
      return messageOf(error);
    }
  };

  return (
    <>
      <PageHeading title={campaign.brief.title}>
        <Link href={`/audit?campaign=${campaign.id}`} className="text-sm font-semibold text-brand underline">
          View this campaign&apos;s audit log
        </Link>
      </PageHeading>
      <Stepper current={step} available={available} onSelect={goTo} />
      {step === 'brief' &&
        (campaign.status === 'planning' ? (
          <BriefForm
            key={campaign.version}
            initial={campaign.brief}
            submitLabel="Save and update recommendations"
            note="Saving replaces the current recommendations and any budget changes."
            onSubmit={async (brief) => {
              accept(await api.updateBrief(campaign.id, brief));
              goTo('plan');
            }}
          />
        ) : (
          <BriefSummary brief={campaign.brief} />
        ))}
      {step === 'plan' && <PlanStep campaign={campaign} run={run} />}
      {step === 'drafts' && <DraftsStep campaign={campaign} run={run} onContinue={() => goTo('launch')} />}
      {step === 'launch' && <LaunchStep campaign={campaign} run={run} onBack={() => goTo('drafts')} />}
    </>
  );
}
