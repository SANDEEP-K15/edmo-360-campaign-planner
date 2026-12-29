import type { CheckIssue, TextPart } from './types';

/**
 * Phrases that promise admission or an outcome. To change policy, edit this list:
 * the checks, the rules panel in the UI and the LLM prompt all read from it.
 *
 * Patterns run against normalized text (see `normalize`). They look for a promise and
 * its subject within one sentence, and skip negated wording, so an honest disclaimer
 * such as "Admission is not guaranteed" is allowed.
 */
export interface ClaimRule {
  id: string;
  label: string;
  examples: string[];
  suggestion: string;
  patterns: RegExp[];
}

const NOT_NEGATED = String.raw`(?<!(?:\b(?:not|never|no|cannot|without)|n't)\s(?:be\s|a\s)?)(?<!\bneither [^.!?]{1,60} nor [^.!?]{1,40} (?:is|are|can be)\s)`;
const GUARANTEE = String.raw`${NOT_NEGATED}\b(?:guarante\w*|assured|promised)\b`;
/** Verbs that promise only with a direct object, so "we promise a lively talk about careers" is fine. */
const PROMISE = String.raw`${NOT_NEGATED}\b(?:promis(?:e|es|ing)|ensur(?:e|es|ing)|assur(?:e|es|ing)|secur(?:e|es|ing)) (?:(?:you|students|graduates|attendees|applicants) )?(?:(?:a|an|the|your) )?(?:\w+ )?`;
/** "You will", unless it is denied: "attending does not mean you will be admitted". */
const YOU_WILL = String.raw`(?<!(?:\bnot|n't) (?:mean|imply|guarantee|promise) (?:that )?)\b(?:you will|you'll)`;
/** The start of a sentence, so "Get admitted" is caught and "Learn how to get admitted" is not. */
const START = String.raw`(?:^|[.!?:;,] ?)`;
const NEARBY = String.raw`[^.!?]{0,40}`;
const PROGRAM = String.raw`(?:the|our|your|a) (?:\w+ ){0,2}(?:program|university|course|degree|cohort|mba)\b(?!'s)`;
const DECISION = String.raw`(?:admission|admittance|acceptance)`;
const ADMISSION = String.raw`\b(?:admission|admissions|admittance|acceptance|enrollment|admitted|accepted|(?:place|spot|seat) (?:in|on) ${PROGRAM}|entry(?! to (?:the|our|this) (?:event|webinar|session|workshop|tour|open house)))\b`;
const OUTCOME = String.raw`\b(?:jobs?|careers?|salary|salaries|employment|placements?|promotions?|raise|internships?|interviews?|scholarships?|graduation|degree|success|results|income|hired|future)\b`;
const EVERYONE = String.raw`\b(?:everyone|everybody|(?:all|every|each|100 ?(?:%|percent) of)(?: of)?(?: our| the)? (?:graduates?|students?|attendees?|applicants?|alumni|participants?))`;

const either = (a: string, b: string) => [new RegExp(`${a}${NEARBY}${b}`), new RegExp(`${b}${NEARBY}${a}`)];

export const CLAIM_RULES: ClaimRule[] = [
  {
    id: 'guaranteed-admission',
    label: 'Guaranteed admission',
    examples: ['Guaranteed admission', 'Your acceptance is guaranteed', '100% acceptance', 'We promise you admission'],
    suggestion: 'Describe how to apply, not the decision.',
    patterns: [
      ...either(GUARANTEE, ADMISSION),
      new RegExp(String.raw`${PROMISE}${DECISION}\b`),
      /\b100 ?(?:%|percent) (?:admission|admissions|admittance|acceptance|admit)\b/,
      /\b(?:automatic|instant) (?:admission|admittance|acceptance)\b/,
      new RegExp(String.raw`\byour ${DECISION} is (?:certain|secure|secured)\b`),
    ],
  },
  {
    id: 'promised-admission',
    label: 'Promised admission decision',
    examples: ["You'll be admitted", 'Everyone gets in', 'Register and get accepted'],
    suggestion: 'Say what attendees will learn about the application.',
    patterns: [
      new RegExp(String.raw`${YOU_WILL} (?:be |get |definitely |already )*(?:admitted|accepted)\b`),
      /\b(?:you are|you're) (?:already |definitely )*(?:admitted|accepted)\b/,
      new RegExp(String.raw`${YOU_WILL} (?:be offered|receive|get|gain|have) (?:an? |your )?(?:offer of )?${DECISION}(?= ?(?:$|[.!?,;:]|(?:to|into|in|on|for|and|at|after)\b))`),
      new RegExp(String.raw`${YOU_WILL} get into ${PROGRAM}`),
      /(?<!\bnot )\b(?:sure|certain|bound) to (?:be|get) (?:admitted|accepted)\b/,
      new RegExp(String.raw`${EVERYONE} (?:is|are|gets?|will be|will get) (?:admitted|accepted|in\b(?! (?:touch|the|a|an|on)\b))`),
      /\bno (?:one|applicants?|students?) (?:is|are|gets|will be) (?:ever )?(?:rejected|denied admission)\b/,
      /\b(?:attend|register|join|apply|sign up) (?:\w+ ){0,3}(?:and|to) (?:get|be) (?:admitted|accepted)\b/,
      new RegExp(String.raw`${START}get (?:admitted|accepted)\b`),
    ],
  },
  {
    id: 'guaranteed-outcome',
    label: 'Guaranteed job, salary or outcome',
    examples: ['Guaranteed job', 'A salary increase, guaranteed', '100% job placement', 'We promise a job after graduation'],
    suggestion: 'Describe the support on offer, such as career coaching.',
    patterns: [
      ...either(GUARANTEE, OUTCOME),
      new RegExp(String.raw`${PROMISE}(?:(?:get|find|land) (?:a |an )?)?(?:jobs?|salary|employment|placements?|promotions?|internships?|scholarships?)\b(?! (?:fairs?|market|search))`),
      /\b100 ?(?:%|percent) (?:job |career |employment )?(?:placement|employment|success|hired|graduation)\b/,
      new RegExp(String.raw`${NOT_NEGATED}\b100 ?(?:%|percent) guaranteed\b`),
    ],
  },
  {
    id: 'promised-outcome',
    label: 'Promised job or salary',
    examples: ["You'll get a job", 'Every graduate gets a job', 'Double your salary', 'You will earn $120,000'],
    suggestion: 'Say what the program teaches, or cite published figures outside the ad.',
    patterns: [
      new RegExp(String.raw`${YOU_WILL} (?:definitely |surely )?(?:get|land|have|secure|find) (?:a|an|your|the) (?:\w+ ){0,2}(?:job|career|promotion|raise|internship|scholarship)\b`),
      new RegExp(String.raw`${YOU_WILL} (?:be hired|get hired|get promoted|be promoted|graduate|succeed)\b`),
      new RegExp(String.raw`${YOU_WILL} (?:earn|make) (?:\w+ ){0,3}\$? ?\d`),
      new RegExp(String.raw`${EVERYONE} (?:will )?(?:(?:gets?|finds?|lands?|have|has|receives?) (?:an? )?(?:\w+ )?(?:jobs?|promotions?|raises?|internships?|scholarships?)|(?:is|are|be|gets?) (?:hired|employed|promoted))\b`),
      new RegExp(String.raw`${START}(?:get|land|find|secure) (?:a|an|your) (?:\w+ ){0,2}(?:job|promotion|raise)\b(?! (?:fair|market|search))`),
      /\b(?:double|triple|increase|boost|raise) your (?:salary|income|pay|earnings)\b/,
      /\bearn (?:\w+ ){0,2}\$ ?\d{1,3}(?:k\b|,\d{3})/,
    ],
  },
];

/** Undoes styling that would let a phrase slip past: case, curly quotes, hidden characters, extra spaces. */
export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[-\u2010-\u2015_*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function checkProhibitedClaims(parts: TextPart[]): CheckIssue[] {
  return parts.flatMap((part) => {
    const text = normalize(part.text);
    return CLAIM_RULES.flatMap((rule): CheckIssue[] => {
      const match = rule.patterns.map((pattern) => pattern.exec(text)).find((m) => m !== null);
      if (!match) return [];
      return [
        {
          code: 'PROHIBITED_CLAIM',
          path: part.path,
          message: `${part.label} makes a claim we cannot promise ("${match[0].trim()}"). ${rule.suggestion}`,
        },
      ];
    });
  });
}
