'use client';

import { useState } from 'react';
import { api } from '@/lib/client/api';
import type { AssetView } from '@/lib/domain/campaign';
import type { AssetContent } from '@/lib/domain/schemas';
import { AssetEditor } from './asset-editor';
import { AssetPreview } from './asset-preview';
import type { RunTask } from './campaign-workspace';
import { Badge, Button, Notice } from './ui';

export function AssetCard({ campaignId, asset, locked, run }: { campaignId: string; asset: AssetView; locked: boolean; run: RunTask }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'regenerate' | 'save' | null>(null);
  const [error, setError] = useState('');
  const approved = asset.status === 'approved';
  const blocked = asset.issues.length > 0;

  async function perform(action: NonNullable<typeof busy>, task: Parameters<RunTask>[0]) {
    setBusy(action);
    const message = await run(task);
    setError(message ?? '');
    setBusy(null);
    return message === null;
  }

  const approve = () => perform('approve', () => api.approveAsset(campaignId, asset.id, asset.revision));
  const regenerate = () => perform('regenerate', () => api.regenerateAsset(campaignId, asset.id, asset.revision));
  const save = async (content: AssetContent) => {
    if (await perform('save', () => api.editAsset(campaignId, asset.id, asset.revision, content))) setEditing(false);
  };

  return (
    <article aria-label={asset.name} className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="text-lg">{asset.name}</h2>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted">Written by {asset.generatedBy === 'llm' ? 'AI' : 'template'}</span>
          <Badge tone={approved ? 'good' : blocked ? 'bad' : 'warn'}>{approved ? 'Approved' : blocked ? 'Blocked' : 'Needs review'}</Badge>
        </div>
      </header>
      <div className="space-y-4 p-5">
        {editing ? (
          <AssetEditor key={asset.revision} content={asset.content} saving={busy === 'save'} onSave={save} onCancel={() => setEditing(false)} />
        ) : (
          <>
            <AssetPreview content={asset.content} />
            {asset.generationNote && <Notice tone="warn">{asset.generationNote}</Notice>}
            {blocked && <Notice tone="bad" title="Approval is blocked" items={asset.issues.map((issue) => issue.message)} />}
          </>
        )}
        {error && <Notice tone="bad" title={error} />}
        {!editing && !locked && (
          <div className="flex flex-wrap items-center gap-2">
            {!approved && (
              <Button onClick={approve} disabled={blocked || busy !== null}>
                {busy === 'approve' ? 'Approving…' : 'Approve'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setEditing(true)} disabled={busy !== null}>
              Edit
            </Button>
            <Button variant="secondary" onClick={regenerate} disabled={busy !== null}>
              {busy === 'regenerate' ? 'Regenerating…' : 'Regenerate'}
            </Button>
            {approved && <span className="text-sm text-muted">Changing it will need a new approval.</span>}
          </div>
        )}
        {approved && <p className="text-sm text-muted">Approved by {asset.approvedBy}</p>}
      </div>
    </article>
  );
}
