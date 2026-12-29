import { runChecks, type CheckIssue } from '@/lib/checks';
import { CHANNELS } from './channels';
import { isInPast } from './dates';
import type { Asset, Campaign } from './types';

/**
 * Read-only rules about a campaign: its totals and what stands in the way of the next step.
 * The service enforces these blockers and the API returns them, so the UI shows
 * exactly the reasons the server would give.
 */

export interface PlanSummary {
  totalBudget: number;
  paidBudget: number;
  estimatedRegistrations: number;
  registrationGoal: number;
  /** Positive when the plan is over budget. */
  overBudgetBy: number;
  /** Positive when the plan falls short of the goal. */
  shortOfGoalBy: number;
}

export function summarizePlan({ options, brief }: Campaign): PlanSummary {
  const selected = options.filter((o) => o.selected);
  const totalBudget = selected.reduce((sum, o) => sum + o.budget, 0);
  const estimatedRegistrations = selected.reduce((sum, o) => sum + o.estimatedRegistrations, 0);
  return {
    totalBudget,
    paidBudget: brief.paidBudget,
    estimatedRegistrations,
    registrationGoal: brief.registrationGoal,
    overBudgetBy: Math.max(0, totalBudget - brief.paidBudget),
    shortOfGoalBy: Math.max(0, brief.registrationGoal - estimatedRegistrations),
  };
}

/** Missing the goal is a judgement call, so it is shown as a warning and is not a blocker. */
export function planBlockers(campaign: Campaign): string[] {
  const selected = campaign.options.filter((o) => o.selected);
  const { overBudgetBy } = summarizePlan(campaign);
  const blockers: string[] = [];
  if (selected.length === 0) blockers.push('Select at least one channel.');
  if (overBudgetBy > 0) {
    blockers.push(`The selected channels are $${overBudgetBy.toLocaleString('en-US')} over the brief's budget.`);
  }
  for (const option of selected) {
    const { kind, name } = CHANNELS[option.channel];
    if (kind === 'paid' && option.budget === 0) blockers.push(`${name} needs a budget, or deselect it.`);
  }
  return blockers;
}

/** Re-runs the checks on approved assets too, in case the rules changed after approval. */
export function launchBlockers(campaign: Campaign, now: Date): string[] {
  const blockers: string[] = [];
  if (campaign.assets.length === 0) blockers.push('There are no approved assets to launch.');
  for (const asset of campaign.assets) {
    if (asset.status !== 'approved') blockers.push(`${asset.name} is not approved.`);
    else if (runChecks(asset.content).length > 0) blockers.push(`${asset.name} no longer passes the checks.`);
  }
  if (isInPast(campaign.brief, now)) blockers.push('The event date has already passed.');
  return blockers;
}

export type AssetView = Asset & { issues: CheckIssue[] };

/** What the API returns: the stored campaign plus everything derived from it. */
export interface CampaignView extends Omit<Campaign, 'assets'> {
  assets: AssetView[];
  summary: PlanSummary;
  planBlockers: string[];
  launchBlockers: string[];
}

export function toCampaignView(campaign: Campaign, now: Date): CampaignView {
  return {
    ...campaign,
    assets: campaign.assets.map((asset) => ({ ...asset, issues: runChecks(asset.content) })),
    summary: summarizePlan(campaign),
    planBlockers: planBlockers(campaign),
    launchBlockers: launchBlockers(campaign, now),
  };
}
