'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import { money } from '@/lib/client/format';
import type { CampaignView } from '@/lib/domain/campaign';
import { CHANNELS } from '@/lib/domain/channels';
import type { OptionPatch } from '@/lib/domain/schemas';
import type { ChannelOption } from '@/lib/domain/types';
import type { RunTask } from './campaign-workspace';
import { Button, Notice } from './ui';

const SAVE_DELAY_MS = 500;
const isValidBudget = (text: string) => /^\d{1,7}$/.test(text) && Number(text) <= 1_000_000;

export function PlanStep({ campaign, run }: { campaign: CampaignView; run: RunTask }) {
  /** Budgets typed but not yet confirmed by the server, by option id. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const locked = campaign.status !== 'planning';
  const unsaved = Object.keys(typed).length > 0;

  async function save(optionId: string, patch: OptionPatch) {
    setError((await run(() => api.updateOption(campaign.id, optionId, patch))) ?? '');
  }

  function editBudget(optionId: string, text: string) {
    setTyped((all) => ({ ...all, [optionId]: text }));
    clearTimeout(timers.current[optionId]);
    if (!isValidBudget(text)) return;
    timers.current[optionId] = setTimeout(async () => {
      await save(optionId, { budget: Number(text) });
      // Drop the typed value unless the user has typed something newer in the meantime.
      setTyped((all) => (all[optionId] === text ? Object.fromEntries(Object.entries(all).filter(([id]) => id !== optionId)) : all));
    }, SAVE_DELAY_MS);
  }

  async function approve() {
    setBusy(true);
    setError((await run(() => api.approvePlan(campaign.id, campaign.version))) ?? '');
    setBusy(false);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <ul className="card divide-y divide-line">
        {campaign.options.map((option) => (
          <OptionRow
            key={option.id}
            option={option}
            locked={locked || busy}
            typedBudget={typed[option.id]}
            onToggle={(selected) => save(option.id, { selected })}
            onBudget={(text) => editBudget(option.id, text)}
          />
        ))}
      </ul>

      <section aria-label="Plan total" className="card space-y-5 p-5 lg:sticky lg:top-4">
        <PlanTotals campaign={campaign} updating={unsaved} />
        {!locked && campaign.planBlockers.length > 0 && <Notice tone="bad" title="Fix this before approving" items={campaign.planBlockers} />}
        {error && <Notice tone="bad" title={error} />}
        {locked ? (
          <p className="text-sm text-muted">This plan is approved and locked.</p>
        ) : (
          <>
            <Button className="w-full" onClick={approve} disabled={busy || unsaved || campaign.planBlockers.length > 0}>
              {busy ? 'Drafting assets…' : 'Approve plan'}
            </Button>
            <p className="text-sm text-muted">Approving locks the channels and budgets, then drafts an ad for each channel, a landing page and a registration form.</p>
          </>
        )}
      </section>
    </div>
  );
}

function OptionRow({ option, locked, typedBudget, onToggle, onBudget }: { option: ChannelOption; locked: boolean; typedBudget?: string; onToggle: (selected: boolean) => void; onBudget: (text: string) => void }) {
  const channel = CHANNELS[option.channel];
  const budgetText = typedBudget ?? String(option.budget);
  const invalid = !isValidBudget(budgetText);
  return (
    <li className={`grid gap-4 p-5 sm:grid-cols-[1fr_9rem] ${option.selected ? '' : 'bg-canvas/70'}`}>
      <div className="flex gap-3">
        <input id={`select-${option.id}`} type="checkbox" checked={option.selected} disabled={locked} onChange={(e) => onToggle(e.target.checked)} className="mt-1 size-5 shrink-0 accent-brand" />
        <div className="space-y-1.5">
          <label htmlFor={`select-${option.id}`} className="text-lg leading-tight font-semibold">
            {channel.name}
          </label>
          <p className="text-sm">
            <span className="font-semibold">Audience: </span>
            {option.audience}
          </p>
          <p className="text-sm text-muted">
            <span className="font-semibold">Why: </span>
            {option.rationale}
          </p>
        </div>
      </div>
      <div className="pl-8 sm:pl-0">
        <label htmlFor={`budget-${option.id}`} className="text-sm font-semibold">
          Budget
        </label>
        <div className="relative mt-1">
          <span className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">$</span>
          <input
            id={`budget-${option.id}`}
            type="text"
            inputMode="numeric"
            value={budgetText}
            disabled={locked}
            aria-invalid={invalid || undefined}
            aria-describedby={`estimate-${option.id}`}
            onChange={(e) => onBudget(e.target.value.replace(/[$,\s]/g, ''))}
            className="input pl-7 tabular-nums disabled:border-line disabled:bg-canvas"
          />
        </div>
        <p id={`estimate-${option.id}`} className="mt-1.5 text-sm">
          {invalid ? (
            <span className="text-danger">Enter whole dollars, up to $1,000,000.</span>
          ) : typedBudget !== undefined ? (
            <span className="text-muted">Updating…</span>
          ) : (
            <>
              <span className="font-semibold tabular-nums">{option.estimatedRegistrations} {option.estimatedRegistrations === 1 ? 'registration' : 'registrations'}</span>
              <span className="block text-muted">at {money(option.costPerRegistration)} each</span>
            </>
          )}
        </p>
      </div>
    </li>
  );
}

function PlanTotals({ campaign, updating }: { campaign: CampaignView; updating: boolean }) {
  const { totalBudget, paidBudget, estimatedRegistrations, registrationGoal, overBudgetBy, shortOfGoalBy } = campaign.summary;
  return (
    <div className={`space-y-5 transition-opacity ${updating ? 'opacity-50' : ''}`} aria-live="polite">
      <Meter
        label="Estimated registrations"
        value={estimatedRegistrations}
        target={registrationGoal}
        text={`${estimatedRegistrations.toLocaleString('en-US')} of ${registrationGoal.toLocaleString('en-US')}`}
        verdict={shortOfGoalBy > 0 ? `${shortOfGoalBy.toLocaleString('en-US')} short of the goal. You can still approve.` : 'Meets the goal'}
        color={shortOfGoalBy > 0 ? 'bg-[#c98412]' : 'bg-brand'}
      />
      <Meter
        label="Selected budget"
        value={totalBudget}
        target={paidBudget}
        text={`${money(totalBudget)} of ${money(paidBudget)}`}
        verdict={overBudgetBy > 0 ? `${money(overBudgetBy)} over budget` : totalBudget < paidBudget ? `${money(paidBudget - totalBudget)} unspent` : 'Fully allocated'}
        color={overBudgetBy > 0 ? 'bg-danger' : 'bg-brand'}
      />
    </div>
  );
}

function Meter({ label, value, target, text, verdict, color }: { label: string; value: number; target: number; text: string; verdict: string; color: string }) {
  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{text}</p>
      <div className="my-1.5 h-2 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full transition-[width] ${color}`} style={{ width: `${Math.min(100, (value / target) * 100)}%` }} />
      </div>
      <p className="text-sm text-muted">{verdict}</p>
    </div>
  );
}
