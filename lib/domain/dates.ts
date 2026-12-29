import { TIMEZONES, type TimezoneId } from './catalog';

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** True for a real calendar moment such as "2027-01-14T18:00", false for Feb 31. */
export function isValidLocalDateTime(value: string): boolean {
  if (!LOCAL_DATE_TIME.test(value)) return false;
  const parsed = new Date(`${value}:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

/** The wall-clock time in `timezone` at a given instant, as "YYYY-MM-DDTHH:mm". */
export function toLocalDateTime(instant: Date, timezone: TimezoneId): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

/** Both sides are wall-clock times in the same zone, so they compare as plain strings. */
export function isInPast(event: { startsAt: string; timezone: TimezoneId }, now: Date): boolean {
  return event.startsAt <= toLocalDateTime(now, event.timezone);
}

function format(startsAt: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${startsAt}:00Z`));
}

/** "Jan 14" */
export function shortDate(startsAt: string): string {
  return format(startsAt, { month: 'short', day: 'numeric' });
}

/** "Thursday, January 14 at 6:00 PM ET" */
export function longDate(event: { startsAt: string; timezone: TimezoneId }): string {
  const day = format(event.startsAt, { weekday: 'long', month: 'long', day: 'numeric' });
  const time = format(event.startsAt, { hour: 'numeric', minute: '2-digit' });
  return `${day} at ${time} ${TIMEZONES[event.timezone]}`;
}
