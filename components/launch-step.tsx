'use client';

import { useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { money, timestamp } from '@/lib/client/format';
import type { CampaignView } from '@/lib/domain/campaign';
import { CHANNELS } from '@/lib/domain/channels';
import type { LaunchRecord } from '@/lib/domain/types';
import type { RunTask } from './campaign-workspace';
import { Badge, Button, Notice } from './ui';

export function LaunchStep({ campaign, run, onBack }: { campaign: CampaignView; run: RunTask; onBack: () => void }) {
  return campaign.launch ? <LiveSummary launch={campaign.launch} /> : <ReadyToLaunch campaign={campaign} run={run} onBack={onBack} />;
}

function ReadyToLaunch({ campaign, run, onBack }: { campaign: CampaignView; run: RunTask; onBack: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { summary, launchBlockers, assets, options } = campaign;
  const channels = options.filter((o) => o.selected).map((o) => CHANNELS[o.channel].name);

  async function launch() {
    setBusy(true);
    const message = await run(() => api.launch(campaign.id, campaign.version));
    // On success this component is replaced by the live summary.
    if (message !== null) {
      setError(message);
      setBusy(false);
      dialog.current?.close();
    }
  }

  return (
    <div className="card max-w-3xl space-y-6 p-6 sm:p-8">
      <h2 className="text-xl">{launchBlockers.length === 0 ? 'Everything is approved' : 'Not ready to launch yet'}</h2>
      <ul className="divide-y divide-line border-y border-line">
        {assets.map((asset) => (
          <li key={asset.id} className="flex items-center justify-between py-2.5">
            {asset.name}
            <Badge tone={asset.status === 'approved' ? 'good' : 'warn'}>{asset.status === 'approved' ? 'Approved' : 'Not approved'}</Badge>
          </li>
        ))}
      </ul>
      {launchBlockers.length > 0 && <Notice tone="bad" title="Fix this before launching" items={launchBlockers} />}
      {error && <Notice tone="bad" title={error} />}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => dialog.current?.showModal()} disabled={launchBlockers.length > 0}>
          Review and launch
        </Button>
        <Button variant="secondary" onClick={onBack}>
          Back to drafts
        </Button>
      </div>

      <dialog ref={dialog} aria-labelledby="launch-title" className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl p-6 backdrop:bg-ink/50 sm:p-8">
        <h2 id="launch-title" className="mb-3 text-xl">
          Launch {campaign.brief.title}?
        </h2>
        <div className="space-y-3">
          <p>
            {assets.length} assets will go live, with {money(summary.totalBudget)} across {channels.join(', ')}.
          </p>
          <p className="text-muted">This is a simulation. Nothing is sent to an ad platform and no money is spent. Assets are locked once the campaign is live.</p>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => dialog.current?.close()} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={launch} disabled={busy}>
            {busy ? 'Launching…' : 'Launch campaign'}
          </Button>
        </div>
      </dialog>
    </div>
  );
}

function LiveSummary({ launch }: { launch: LaunchRecord }) {
  return (
    <div className="space-y-5">
      <Notice tone="good" title={`Live: ${launch.items.length} assets, ${money(launch.totalBudget)}, about ${launch.estimatedRegistrations} registrations expected`}>
        Launched by {launch.launchedBy} on {timestamp(launch.launchedAt)}. Simulated, so nothing was sent to an ad platform.
      </Notice>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <caption className="sr-only">What went live</caption>
          <thead className="border-b border-line text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">Asset</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3 text-right">Budget</th>
              <th scope="col" className="px-4 py-3 text-right">Est. registrations</th>
              <th scope="col" className="px-4 py-3">Simulated reference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {launch.items.map((item) => (
              <tr key={item.assetId}>
                <td className="px-4 py-3 font-semibold">{item.name}</td>
                <td className="px-4 py-3">
                  <Badge tone="good">Live</Badge>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{item.budget === undefined ? 'None' : money(item.budget)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{item.estimatedRegistrations ?? 'None'}</td>
                <td className="px-4 py-3 text-muted">{item.url ?? item.reference}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
