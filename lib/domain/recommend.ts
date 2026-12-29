import { EVENT_TYPES, PROGRAMS, type ProgramLevel } from './catalog';
import { CHANNELS, CHANNEL_IDS, type ChannelId } from './channels';
import { shortDate } from './dates';
import type { Brief } from './schemas';
import type { ChannelOption } from './types';

/**
 * Turns a brief into 4 to 6 channel options with fixed, explainable rules:
 *   1. Start from a budget split for the program level. Undergraduate plans skip LinkedIn.
 *   2. In-person events move weight toward Meta, which targets by location well.
 *   3. Budgets under $1,500 drop retargeting, whose audience would be too small to serve.
 *   4. A paid channel whose share would not pay for one registration is left unselected at $0,
 *      and its money goes to the others. The user can still add it back.
 * The rationale shown to the user restates the rule that applied, so it lives here
 * with the rules and not in the copy generators.
 */

const BUDGET_SPLIT: Record<ProgramLevel, Partial<Record<ChannelId, number>>> = {
  graduate: { linkedin: 30, google_search: 25, meta: 15, retargeting: 12, email: 10, organic_social: 8 },
  undergraduate: { meta: 35, google_search: 22, organic_social: 15, retargeting: 14, email: 14 },
};
const IN_PERSON_ADJUSTMENT: Partial<Record<ChannelId, number>> = { meta: 1.3, linkedin: 0.7 };
const MIN_BUDGET_FOR_RETARGETING = 1500;

export function estimateRegistrations(budget: number, costPerRegistration: number): number {
  return Math.floor(budget / costPerRegistration);
}

export function recommendOptions(brief: Brief): ChannelOption[] {
  const weights = channelWeights(brief);
  const budgets = fundWorkableChannels(brief.paidBudget, weights);
  // Largest budget first, then the channels that were left out.
  const channels = new Set([...budgets.keys(), ...weights.keys()]);
  return [...channels].map((channel) => {
    const { costPerRegistration } = CHANNELS[channel];
    const { audience, rationale } = describe(channel, brief);
    const funded = budgets.has(channel);
    const budget = budgets.get(channel) ?? 0;
    return {
      id: channel,
      channel,
      audience,
      rationale: funded ? rationale : `Left out for now: its share of this budget would not cover one registration, at about $${costPerRegistration}. ${rationale}`,
      budget,
      costPerRegistration,
      estimatedRegistrations: estimateRegistrations(budget, costPerRegistration),
      selected: funded,
    };
  });
}

function channelWeights(brief: Brief): Map<ChannelId, number> {
  const split = BUDGET_SPLIT[PROGRAMS[brief.program].level];
  const { inPerson } = EVENT_TYPES[brief.eventType];
  const weights = new Map<ChannelId, number>();
  for (const channel of CHANNEL_IDS) {
    const base = split[channel];
    if (base === undefined) continue;
    if (channel === 'retargeting' && brief.paidBudget < MIN_BUDGET_FOR_RETARGETING) continue;
    weights.set(channel, base * (inPerson ? (IN_PERSON_ADJUSTMENT[channel] ?? 1) : 1));
  }
  return weights;
}

/** Drops the most expensive paid channel that cannot buy one registration, then splits again. */
function fundWorkableChannels(total: number, weights: Map<ChannelId, number>): Map<ChannelId, number> {
  const budgets = splitBudget(total, weights);
  const tooSmall = [...budgets]
    .filter(([channel, budget]) => CHANNELS[channel].kind === 'paid' && budget < CHANNELS[channel].costPerRegistration)
    .map(([channel]) => channel)
    .sort((a, b) => CHANNELS[b].costPerRegistration - CHANNELS[a].costPerRegistration);
  if (tooSmall.length === 0) return budgets;
  return fundWorkableChannels(total, new Map([...weights].filter(([channel]) => channel !== tooSmall[0])));
}

/** Rounds each share down to $10 and gives the remainder to the largest, so the total is exact. */
function splitBudget(total: number, weights: Map<ChannelId, number>): Map<ChannelId, number> {
  const weightSum = [...weights.values()].reduce((a, b) => a + b, 0);
  const ranked = [...weights].sort((a, b) => b[1] - a[1]);
  const budgets = new Map(ranked.map(([channel, weight]) => [channel, Math.floor((total * weight) / weightSum / 10) * 10]));
  const allocated = [...budgets.values()].reduce((a, b) => a + b, 0);
  const largest = ranked[0]![0];
  budgets.set(largest, budgets.get(largest)! + total - allocated);
  return budgets;
}

function describe(channel: ChannelId, brief: Brief): { audience: string; rationale: string } {
  const program = PROGRAMS[brief.program];
  const event = EVENT_TYPES[brief.eventType];
  const eventName = event.label.toLowerCase();
  const date = shortDate(brief.startsAt);

  switch (channel) {
    case 'meta':
      return {
        audience: `${brief.audience}, on Facebook and Instagram with an interest in ${program.field}`,
        rationale: event.inPerson
          ? `Location targeting reaches people close enough to attend in person, so Meta gets extra weight for in-person events.`
          : `Broad reach at a moderate cost per registration. Good for introducing the ${eventName} to people who are not searching yet.`,
      };
    case 'linkedin':
      return {
        audience: `${brief.audience}, filtered by job title, seniority and industry`,
        rationale: `The most expensive channel here, but the only one that targets by career stage, which matters for a graduate program like the ${program.name}.`,
      };
    case 'google_search':
      return {
        audience: `People searching for ${program.field} programs and events`,
        rationale: `Captures existing intent: these people are already comparing ${program.level} programs in ${program.field}.`,
      };
    case 'retargeting':
      return {
        audience: `Visitors to the ${program.name} pages in the last 90 days who have not registered`,
        rationale: `Lowest cost of the paid channels because these visitors already know the program. Works best as a reminder close to ${date}.`,
      };
    case 'organic_social':
      return {
        audience: 'Current followers, students and alumni of Connected University',
        rationale: 'No media cost. The budget covers creative time, and shares from students and alumni add credibility.',
      };
    case 'email':
      return {
        audience: `Opted-in inquiries interested in ${program.field}`,
        rationale: 'The lowest cost per registration in the plan, because these contacts have already asked to hear from the university.',
      };
  }
}
