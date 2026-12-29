import { summarizePlan } from '@/lib/domain/campaign';
import type { Asset, Campaign, LaunchRecord, LiveItem, User } from '@/lib/domain/types';

/** Simulates going live. No external platform is contacted; every URL is under example.edu. */
export function buildLaunchRecord(campaign: Campaign, actor: User, now: Date): LaunchRecord {
  const { totalBudget, estimatedRegistrations } = summarizePlan(campaign);
  return {
    launchedAt: now.toISOString(),
    launchedBy: actor.email,
    totalBudget,
    estimatedRegistrations,
    items: campaign.assets.map((asset) => toLiveItem(asset, campaign)),
  };
}

function toLiveItem(asset: Asset, campaign: Campaign): LiveItem {
  const { content } = asset;
  const item: LiveItem = {
    assetId: asset.id,
    name: asset.name,
    kind: content.kind,
    reference: `SIM-${asset.id}-${campaign.id}`.toUpperCase(),
  };
  if (content.kind === 'ad') {
    const option = campaign.options.find((o) => o.channel === content.channel);
    return { ...item, channel: content.channel, budget: option?.budget, estimatedRegistrations: option?.estimatedRegistrations };
  }
  const page = `https://connected.example.edu/events/${campaign.id}`;
  return { ...item, url: content.kind === 'landing_page' ? page : `${page}/register` };
}
