import { textParts } from '@/lib/checks/text-parts';
import type { AssetContent } from '@/lib/domain/schemas';
import type { AuditAction, AuditEntry } from '@/lib/domain/types';

export const money = (amount: number) => `$${amount.toLocaleString('en-US')}`;

/** Always in the campus time zone, so the server and the browser render the same text. */
export function timestamp(iso: string): string {
  const text = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(iso));
  return `${text} ET`;
}

export const ACTION_LABELS: Record<AuditAction, string> = {
  'campaign.created': 'Created campaign',
  'brief.edited': 'Edited brief',
  'option.edited': 'Edited channel',
  'plan.approved': 'Approved plan',
  'asset.edited': 'Edited asset',
  'asset.regenerated': 'Regenerated asset',
  'asset.approved': 'Approved asset',
  'campaign.launched': 'Launched',
};

/** The metadata the service writes. Each action sets only some of these; the switch below knows which. */
interface Metadata {
  paidBudget: number;
  registrationGoal: number;
  totalBudget: number;
  estimatedRegistrations: number;
  channels: string[];
  live: string[];
  changes: Record<string, { from: unknown; to: unknown }>;
  revision: number;
  generatedBy: string;
  wasApproved: boolean;
  before: AssetContent;
  after: AssetContent;
}

/** Turns an entry's metadata into readable lines, such as "budget: 600 → 450". */
export function describeEntry({ action, metadata }: AuditEntry): string[] {
  const m = metadata as unknown as Metadata;
  switch (action) {
    case 'campaign.created':
      return [`${money(m.paidBudget)} budget, goal of ${m.registrationGoal} registrations`];
    case 'brief.edited':
    case 'option.edited': {
      const changes = Object.entries(m.changes);
      return changes.length > 0 ? changes.map(([key, { from, to }]) => `${key}: ${from} → ${to}`) : ['No values changed'];
    }
    case 'plan.approved':
      return [`${money(m.totalBudget)} across ${m.channels.length} channels, about ${m.estimatedRegistrations} registrations`];
    case 'asset.edited':
      return [...withdrawn(m.wasApproved), ...changedText(m.before, m.after)];
    case 'asset.regenerated':
      return [...withdrawn(m.wasApproved), `Revision ${m.revision}, written by ${m.generatedBy === 'llm' ? 'AI' : 'template'}`];
    case 'asset.approved':
      return [`Revision ${m.revision}`];
    case 'campaign.launched':
      return [`${m.live.length} assets live, ${money(m.totalBudget)}`];
  }
}

const withdrawn = (wasApproved: boolean) => (wasApproved ? ['Earlier approval withdrawn'] : []);

function changedText(before: AssetContent, after: AssetContent): string[] {
  const old = new Map(textParts(before).map((part) => [part.path, part]));
  const current = new Map(textParts(after).map((part) => [part.path, part]));
  const lines = [
    ...[...old.values()].filter((part) => !current.has(part.path)).map((part) => `Removed: ${part.text}`),
    ...[...current.values()].filter((part) => old.get(part.path)?.text !== part.text).map((part) => `${part.label}: ${part.text}`),
  ];
  return lines.length > 0 ? lines : ['No text changed'];
}
