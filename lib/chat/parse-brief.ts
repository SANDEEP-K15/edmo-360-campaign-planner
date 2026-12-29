import { DEFAULT_TIMEZONE, EVENT_TYPES, PROGRAMS } from '@/lib/domain/catalog';
import { isInPast, longDate, toLocalDateTime } from '@/lib/domain/dates';
import { recommendOptions } from '@/lib/domain/recommend';
import { briefSchema, type Brief } from '@/lib/domain/schemas';

/** Reads a brief out of a sentence such as "Plan a webinar for the Online MBA on Jan 14 with $4,000". */
export type ParsedBrief = { ok: true; brief: Brief; assumptions: string[] } | { ok: false; problem: string };

const DEFAULT_TIME = '18:00';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

export function parseBrief(message: string, now: Date): ParsedBrief {
  const text = message.toLowerCase();
  const eventType = findByAlias(text, EVENT_TYPES);
  const program = findByAlias(text, PROGRAMS);
  const date = findDate(text, now);
  const paidBudget = findBudget(text);

  const missing = [
    !eventType && 'the event type (webinar, info session, open house, campus tour or workshop)',
    !program && `the program (${Object.values(PROGRAMS).map((p) => p.shortName).join(', ')})`,
    !date && 'the date, such as Jan 14',
    !paidBudget && 'the budget, such as $4,000',
  ].filter((item) => item !== false);
  if (!eventType || !program || !date || !paidBudget) {
    return { ok: false, problem: `I still need ${joinList(missing)}. Please send it all in one message.` };
  }

  const assumptions: string[] = [];
  const time = findTime(text);
  if (!time) assumptions.push('Start time: 6:00 PM ET');
  const title = message.match(/["“]([^"”]{3,120})["”]/)?.[1];
  const { level, field, name } = PROGRAMS[program];
  const audience = message.match(/\b(?:targeting|aimed at)\s+(.+?)(?=\s+(?:on|with|for)\s|[.,;]|$)/i)?.[1];
  if (!audience) assumptions.push('Audience: based on the program');

  const draft: Brief = {
    eventType,
    program,
    title: title ?? `${name} ${EVENT_TYPES[eventType].label}`,
    startsAt: `${date}T${time ?? DEFAULT_TIME}`,
    timezone: DEFAULT_TIMEZONE,
    audience: audience ?? (level === 'graduate' ? `Working professionals interested in ${field}` : `High school students and families interested in ${field}`),
    registrationGoal: 1,
    paidBudget,
  };
  const goal = findGoal(text);
  if (goal) draft.registrationGoal = goal;

  const result = briefSchema.safeParse(draft);
  if (!result.success) return { ok: false, problem: result.error.issues[0]!.message };
  if (isInPast(result.data, now)) return { ok: false, problem: `${longDate(result.data)} has already passed. Choose a future date.` };
  if (!goal) {
    const estimate = recommendOptions(result.data).reduce((sum, o) => sum + o.estimatedRegistrations, 0);
    result.data.registrationGoal = Math.max(1, estimate);
    assumptions.push(`Goal: ${result.data.registrationGoal} registrations, which is what this budget is estimated to bring in`);
  }
  return { ok: true, brief: result.data, assumptions };
}

/** Longest alias first, so "application workshop" wins over "workshop". */
function findByAlias<Id extends string>(text: string, catalog: Record<Id, { aliases: readonly string[] }>): Id | undefined {
  const pairs = (Object.keys(catalog) as Id[]).flatMap((id) => catalog[id].aliases.map((alias) => ({ id, alias })));
  pairs.sort((a, b) => b.alias.length - a.alias.length);
  return pairs.find(({ alias }) => new RegExp(`\\b${alias.replaceAll('.', '\\.')}s?\\b`).test(text))?.id;
}

/** Accepts 2027-01-14, 1/14, 1/14/2027, "Jan 14", "January 14th, 2027" and "14 January". */
function findDate(text: string, now: Date): string | undefined {
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];

  const monthFirst = text.match(new RegExp(`\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4})\\b)?`));
  const dayFirst = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4})\\b)?`));
  const numeric = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);

  let month: number, day: number, year: string | undefined;
  if (monthFirst) [month, day, year] = [monthNumber(monthFirst[1]!), Number(monthFirst[2]), monthFirst[3]];
  else if (dayFirst) [month, day, year] = [monthNumber(dayFirst[2]!), Number(dayFirst[1]), dayFirst[3]];
  else if (numeric) [month, day, year] = [Number(numeric[1]), Number(numeric[2]), numeric[3]];
  else return undefined;

  const monthDay = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (year) return `${year}-${monthDay}`;
  // No year given: take the next time this date comes around.
  const today = toLocalDateTime(now, DEFAULT_TIMEZONE).slice(0, 10);
  const thisYear = Number(today.slice(0, 4));
  const candidate = `${thisYear}-${monthDay}`;
  return candidate >= today ? candidate : `${thisYear + 1}-${monthDay}`;
}

function monthNumber(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3)) + 1;
}

function findTime(text: string): string | undefined {
  const match = text.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/);
  if (!match) return undefined;
  const hour = (Number(match[1]) % 12) + (match[3] === 'pm' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${match[2] ?? '00'}`;
}

function findBudget(text: string): number | undefined {
  const match = text.match(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/) ?? text.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k\b)?\s*(?:dollars|usd|budget)\b/);
  if (!match) return undefined;
  return Math.round(Number(match[1]!.replaceAll(',', '')) * (match[2] ? 1000 : 1));
}

function findGoal(text: string): number | undefined {
  const match = text.match(/\b(\d[\d,]*)\s*(?:registrations|registrants|sign-?ups|attendees|people)\b/) ?? text.match(/\bgoal\s*(?:of|is|:)?\s*(\d[\d,]*)\b/);
  return match ? Number(match[1]!.replaceAll(',', '')) : undefined;
}

export function joinList(items: string[]): string {
  return new Intl.ListFormat('en-US').format(items);
}
