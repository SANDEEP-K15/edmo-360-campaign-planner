/** Fictional Connected University catalogue: the programs and event types a brief can use. */

export type ProgramLevel = 'graduate' | 'undergraduate';

export interface Program {
  name: string;
  /** Kept to 18 characters so it fits inside a 30-character Google headline. */
  shortName: string;
  level: ProgramLevel;
  field: string;
  highlights: [string, string, string];
  /** Phrases the chat parser recognises. */
  aliases: string[];
}

export const PROGRAMS = {
  'online-mba': {
    name: 'Online MBA',
    shortName: 'Online MBA',
    level: 'graduate',
    field: 'business leadership',
    highlights: ['Evening classes built around a work week', 'Live case discussions with faculty', 'Part-time and accelerated pacing'],
    aliases: ['online mba', 'mba'],
  },
  'ms-data-science': {
    name: 'MS in Data Science',
    shortName: 'MS Data Science',
    level: 'graduate',
    field: 'data science',
    highlights: ['Applied projects with real datasets', 'Statistics and machine learning core', 'Online or on-campus study'],
    aliases: ['data science'],
  },
  'ms-nursing': {
    name: 'MS in Nursing',
    shortName: 'MS Nursing',
    level: 'graduate',
    field: 'advanced nursing practice',
    highlights: ['Clinical placements planned with an advisor', 'Coursework designed for working nurses', 'Small cohort seminars'],
    aliases: ['nursing', 'msn'],
  },
  'med-leadership': {
    name: 'M.Ed. in Educational Leadership',
    shortName: 'M.Ed. Leadership',
    level: 'graduate',
    field: 'educational leadership',
    highlights: ['Projects based in your own school', 'Weekend intensives', 'Mentoring from practising principals'],
    aliases: ['educational leadership', 'education leadership', 'm.ed', 'med leadership'],
  },
  'bs-computer-science': {
    name: 'BS in Computer Science',
    shortName: 'BS Computer Sci',
    level: 'undergraduate',
    field: 'computer science',
    highlights: ['Coding studio from the first semester', 'Undergraduate research groups', 'Peer tutoring every weekday'],
    aliases: ['computer science'],
  },
  'ba-psychology': {
    name: 'BA in Psychology',
    shortName: 'BA Psychology',
    level: 'undergraduate',
    field: 'psychology',
    highlights: ['Hands-on research methods labs', 'Community placement electives', 'Flexible double-major options'],
    aliases: ['psychology'],
  },
} as const satisfies Record<string, Program>;

export type ProgramId = keyof typeof PROGRAMS;
export const PROGRAM_IDS = Object.keys(PROGRAMS) as [ProgramId, ...ProgramId[]];

export interface EventType {
  label: string;
  shortLabel: string;
  inPerson: boolean;
  aliases: string[];
}

export const EVENT_TYPES = {
  webinar: { label: 'Webinar', shortLabel: 'Webinar', inPerson: false, aliases: ['webinar'] },
  info_session: { label: 'Info Session', shortLabel: 'Info Session', inPerson: false, aliases: ['info session', 'information session'] },
  open_house: { label: 'Open House', shortLabel: 'Open House', inPerson: true, aliases: ['open house', 'open day'] },
  campus_tour: { label: 'Campus Tour', shortLabel: 'Campus Tour', inPerson: true, aliases: ['campus tour', 'campus visit'] },
  workshop: { label: 'Application Workshop', shortLabel: 'Workshop', inPerson: false, aliases: ['application workshop', 'workshop'] },
} as const satisfies Record<string, EventType>;

export type EventTypeId = keyof typeof EVENT_TYPES;
export const EVENT_TYPE_IDS = Object.keys(EVENT_TYPES) as [EventTypeId, ...EventTypeId[]];

export const TIMEZONES = {
  'America/New_York': 'ET',
  'America/Chicago': 'CT',
  'America/Denver': 'MT',
  'America/Los_Angeles': 'PT',
} as const;

export type TimezoneId = keyof typeof TIMEZONES;
export const TIMEZONE_IDS = Object.keys(TIMEZONES) as [TimezoneId, ...TimezoneId[]];
export const DEFAULT_TIMEZONE: TimezoneId = 'America/New_York';
