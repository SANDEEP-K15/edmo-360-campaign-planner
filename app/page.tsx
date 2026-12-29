import Link from 'next/link';
import { plannerPage } from '@/components/planner-gate';
import { Badge, PageHeading, buttonClass, type Tone } from '@/components/ui';
import { money } from '@/lib/client/format';
import { EVENT_TYPES, PROGRAMS } from '@/lib/domain/catalog';
import type { CampaignView } from '@/lib/domain/campaign';
import { longDate } from '@/lib/domain/dates';

export default function CampaignsPage() {
  return plannerPage(async (service) => {
    const campaigns = await service.list();
    return (
      <>
        <PageHeading title="Campaigns">
          <Link href="/campaigns/new" className={buttonClass()}>
            New campaign
          </Link>
        </PageHeading>
        {campaigns.length === 0 ? (
          <div className="card p-10 text-center">
            <h2 className="text-lg">No campaigns yet</h2>
            <p className="mx-auto mt-1 max-w-md text-muted">Start with a brief for your event. The planner recommends channels and budgets, drafts the copy, and launches once you have approved everything.</p>
          </div>
        ) : (
          <ul className="card divide-y divide-line">
            {campaigns.map((campaign) => (
              <CampaignRow key={campaign.id} campaign={campaign} />
            ))}
          </ul>
        )}
      </>
    );
  });
}

function CampaignRow({ campaign }: { campaign: CampaignView }) {
  const { brief, summary } = campaign;
  const status = statusOf(campaign);
  return (
    <li>
      <Link href={`/campaigns/${campaign.id}`} className="grid gap-x-6 gap-y-1 px-5 py-4 first:rounded-t-xl hover:bg-canvas sm:grid-cols-[1fr_auto_10rem] sm:items-center">
        <span className="min-w-0">
          <span className="block font-semibold break-words">{brief.title}</span>
          <span className="text-sm text-muted">
            {EVENT_TYPES[brief.eventType].label}, {PROGRAMS[brief.program].name}, {longDate(brief)}
          </span>
        </span>
        <span className="text-sm text-muted tabular-nums">
          {money(summary.totalBudget)}, {summary.estimatedRegistrations} of {summary.registrationGoal} registrations
        </span>
        <span className="sm:text-right">
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      </Link>
    </li>
  );
}

function statusOf(campaign: CampaignView): { label: string; tone: Tone } {
  if (campaign.status === 'launched') return { label: 'Live (simulated)', tone: 'good' };
  if (campaign.status === 'planning') return { label: 'Plan needs approval', tone: 'warn' };
  const waiting = campaign.assets.filter((a) => a.status === 'draft').length;
  return waiting > 0 ? { label: `${waiting} to approve`, tone: 'warn' } : { label: 'Ready to launch', tone: 'good' };
}
