'use client';

import type { CampaignView } from '@/lib/domain/campaign';
import { AssetCard } from './asset-card';
import type { RunTask } from './campaign-workspace';
import { RulesPanel } from './rules-panel';
import { Button } from './ui';

export function DraftsStep({ campaign, run, onContinue }: { campaign: CampaignView; run: RunTask; onContinue: () => void }) {
  const approved = campaign.assets.filter((asset) => asset.status === 'approved').length;
  const total = campaign.assets.length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-semibold" aria-live="polite">
          {approved} of {total} assets approved
        </p>
        <Button onClick={onContinue} disabled={approved < total}>
          {campaign.status === 'launched' ? 'View launch' : 'Continue to launch'}
        </Button>
      </div>
      <RulesPanel />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {campaign.assets.map((asset) => (
          <AssetCard key={asset.id} campaignId={campaign.id} asset={asset} locked={campaign.status === 'launched'} run={run} />
        ))}
      </div>
    </div>
  );
}
