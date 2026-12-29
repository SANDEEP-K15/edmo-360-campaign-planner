import { EVENT_TYPES, PROGRAMS } from '@/lib/domain/catalog';
import type { AssetView, CampaignView } from '@/lib/domain/campaign';
import { CHANNELS } from '@/lib/domain/channels';
import { longDate } from '@/lib/domain/dates';
import type { Brief } from '@/lib/domain/schemas';
import { joinList, parseBrief } from './parse-brief';

/** Something the user can do with one Confirm button. The version pins what they reviewed. */
export type ChatAction =
  | { type: 'create_campaign'; brief: Brief }
  | { type: 'approve_plan'; campaignId: string; version: number }
  | { type: 'approve_asset'; campaignId: string; assetId: string; revision: number }
  | { type: 'launch'; campaignId: string; version: number };

export interface ChatProposal {
  title: string;
  details: string[];
  confirmLabel: string;
  action: ChatAction;
}

export interface ChatReply {
  text: string;
  proposals: ChatProposal[];
}

const say = (text: string, proposals: ChatProposal[] = []): ChatReply => ({ text, proposals });
const money = (amount: number) => `$${amount.toLocaleString('en-US')}`;

const HELP = 'Try "Plan a webinar for the Online MBA on Jan 14 with $4,000". Inside a campaign you can also say "approve the plan", "approve the LinkedIn ad", "launch" or "status".';

/** Works out what the user wants and proposes it. Never changes anything itself. */
export function replyTo(message: string, campaign: CampaignView | null, now: Date): ChatReply {
  const text = message.toLowerCase();
  if (/\b(plan|create|set up|organi[sz]e|promote)\b/.test(text) && !/\bapprove\b/.test(text)) return proposeCampaign(message, now);
  if (/\bapprove\b/.test(text)) return campaign ? proposeApproval(text, campaign) : say('Open a campaign first, then ask me to approve it.');
  if (/\b(launch|go live)\b/.test(text)) return campaign ? proposeLaunch(campaign) : say('Open a campaign first, then ask me to launch it.');
  if (/\b(status|next|left|progress)\b/.test(text)) return campaign ? say(describeStatus(campaign)) : say('Open a campaign and I can tell you where it stands.');
  if (/\$\s?\d/.test(text)) return proposeCampaign(message, now);
  return say(HELP);
}

function proposeCampaign(message: string, now: Date): ChatReply {
  const parsed = parseBrief(message, now);
  if (!parsed.ok) return say(parsed.problem);
  const { brief, assumptions } = parsed;
  return say(assumptions.length > 0 ? `Here is the brief I understood. I assumed:\n${assumptions.map((a) => `• ${a}`).join('\n')}` : 'Here is the brief I understood.', [
    {
      title: brief.title,
      details: [
        `${EVENT_TYPES[brief.eventType].label} for ${PROGRAMS[brief.program].name}`,
        longDate(brief),
        `For: ${brief.audience}`,
        `${money(brief.paidBudget)} budget, goal of ${brief.registrationGoal} registrations`,
      ],
      confirmLabel: 'Confirm and create',
      action: { type: 'create_campaign', brief },
    },
  ]);
}

function proposeApproval(text: string, campaign: CampaignView): ChatReply {
  if (campaign.status === 'launched') return say('This campaign is already live. There is nothing left to approve.');
  if (campaign.status === 'planning') return proposePlanApproval(campaign);

  const drafts = campaign.assets.filter((asset) => asset.status === 'draft');
  if (drafts.length === 0) return say('Every asset is approved. Say "launch" when you are ready.');
  const named = campaign.assets.filter((asset) => isMentioned(asset, text));
  const wanted = named.length > 0 ? named.filter((asset) => asset.status === 'draft') : drafts;
  if (wanted.length === 0) return say(`${joinList(named.map((a) => a.name))} already approved.`);

  const ready = wanted.filter((asset) => asset.issues.length === 0);
  const blocked = wanted.filter((asset) => asset.issues.length > 0);
  const lines = [
    ready.length > 0 && 'Review each one, then confirm it.',
    ...blocked.map((asset) => `${asset.name} is blocked: ${asset.issues[0]!.message}`),
  ].filter((line) => line !== false);
  return say(lines.join('\n'), ready.map((asset) => ({
    title: asset.name,
    details: preview(asset),
    confirmLabel: 'Confirm approval',
    action: { type: 'approve_asset', campaignId: campaign.id, assetId: asset.id, revision: asset.revision },
  })));
}

function proposePlanApproval(campaign: CampaignView): ChatReply {
  if (campaign.planBlockers.length > 0) return say(`The plan cannot be approved yet. ${campaign.planBlockers.join(' ')}`);
  const { totalBudget, estimatedRegistrations, registrationGoal } = campaign.summary;
  return say('Approving locks the channels and budgets, and drafts every asset.', [
    {
      title: 'Approve this plan',
      details: [
        ...campaign.options.filter((o) => o.selected).map((o) => `${CHANNELS[o.channel].name}: ${money(o.budget)}, about ${o.estimatedRegistrations} registrations`),
        `Total: ${money(totalBudget)}, about ${estimatedRegistrations} of ${registrationGoal} registrations`,
      ],
      confirmLabel: 'Confirm approval',
      action: { type: 'approve_plan', campaignId: campaign.id, version: campaign.version },
    },
  ]);
}

function proposeLaunch(campaign: CampaignView): ChatReply {
  if (campaign.status === 'launched') return say('This campaign is already live.');
  if (campaign.status === 'planning') return say('The plan needs approval first. Say "approve the plan".');
  if (campaign.launchBlockers.length > 0) return say(`Not ready to launch. ${campaign.launchBlockers.join(' ')}`);
  return say('Everything is approved. This is a simulated launch, and assets lock once it is live.', [
    {
      title: `Launch ${campaign.brief.title}`,
      details: [...campaign.assets.map((a) => a.name), `Total budget: ${money(campaign.summary.totalBudget)}`],
      confirmLabel: 'Confirm launch',
      action: { type: 'launch', campaignId: campaign.id, version: campaign.version },
    },
  ]);
}

function describeStatus(campaign: CampaignView): string {
  if (campaign.status === 'planning') return campaign.planBlockers.length > 0 ? campaign.planBlockers.join(' ') : 'The plan is ready for your approval.';
  if (campaign.status === 'launched') return `Live, with ${campaign.launch?.items.length} assets running.`;
  const approved = campaign.assets.filter((a) => a.status === 'approved').length;
  return `${approved} of ${campaign.assets.length} assets approved. ${campaign.launchBlockers.length > 0 ? campaign.launchBlockers.join(' ') : 'Ready to launch.'}`;
}

function isMentioned(asset: AssetView, text: string): boolean {
  switch (asset.content.kind) {
    case 'ad':
      return text.includes(CHANNELS[asset.content.channel].name.toLowerCase().split(' ')[0]!); // "google" is enough
    case 'landing_page':
      return text.includes('landing page');
    case 'registration_form':
      return /\bform\b/.test(text);
  }
}

/** The full copy, because the user is about to approve it. */
function preview({ content }: AssetView): string[] {
  switch (content.kind) {
    case 'ad':
      return CHANNELS[content.channel].copyFields.map((f) => `${f.label}: ${content.fields[f.key]}`);
    case 'landing_page':
      return [content.headline, content.subheadline, content.body, ...content.bullets.map((b) => `• ${b}`), `Button: ${content.ctaLabel}`];
    case 'registration_form':
      return [content.title, content.intro, ...content.fields.map((f) => `• ${f.label}${f.required ? ' (required)' : ''}`), `Button: ${content.submitLabel}`];
  }
}
