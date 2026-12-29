import Link from 'next/link';
import { plannerPage } from '@/components/planner-gate';
import { Badge, PageHeading } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/auth/users';
import { ACTION_LABELS, describeEntry, timestamp } from '@/lib/client/format';
import type { AuditEntry } from '@/lib/domain/types';

export default async function AuditPage({ searchParams }: PageProps<'/audit'>) {
  const { campaign } = await searchParams;
  const campaignId = typeof campaign === 'string' ? campaign : undefined;
  return plannerPage(async (service) => {
    const entries = await service.listAudit({ campaignId });
    return (
      <>
        <PageHeading title={campaignId ? `Audit log: ${entries[0]?.campaignTitle ?? 'campaign'}` : 'Audit log'}>
          {campaignId && (
            <div className="flex gap-4 text-sm font-semibold text-brand">
              <Link href={`/campaigns/${campaignId}`}>Back to campaign</Link>
              <Link href="/audit">Show all campaigns</Link>
            </div>
          )}
        </PageHeading>
        {entries.length === 0 ? (
          <p className="card p-10 text-center text-muted">Nothing recorded yet. Every edit, approval and launch will appear here.</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  {['Time', 'User', 'Action', 'Item', 'Details'].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-3 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => (
                  <AuditRow key={entry.id} entry={entry} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  });
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  const tone = entry.action === 'campaign.launched' || entry.action.endsWith('approved') ? 'good' : 'neutral';
  return (
    <tr className="align-top">
      <td className="px-4 py-3 whitespace-nowrap tabular-nums">{timestamp(entry.at)}</td>
      <td className="px-4 py-3">
        <span className="block font-semibold">{entry.actor.name}</span>
        <span className="text-muted">
          {entry.actor.email}, {ROLE_LABELS[entry.actor.role]}
        </span>
      </td>
      <td className="px-4 py-3">
        <Badge tone={tone}>{ACTION_LABELS[entry.action]}</Badge>
      </td>
      <td className="px-4 py-3">
        <span className="block">{entry.target.label}</span>
        {entry.target.label !== entry.campaignTitle && (
          <Link href={`/campaigns/${entry.campaignId}`} className="text-muted underline">
            {entry.campaignTitle}
          </Link>
        )}
      </td>
      <td className="max-w-md px-4 py-3 break-words text-muted">
        {describeEntry(entry).map((line) => (
          <span key={line} className="line-clamp-3 block">
            {line}
          </span>
        ))}
      </td>
    </tr>
  );
}
