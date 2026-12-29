import { EVENT_TYPES, PROGRAMS } from '@/lib/domain/catalog';
import { CHANNELS, LANDING_PAGE_LIMITS, countChars, type ChannelId } from '@/lib/domain/channels';
import { longDate, shortDate } from '@/lib/domain/dates';
import type { AssetContent, Brief } from '@/lib/domain/schemas';
import type { CampaignGenerator, Draft, DraftRequest } from './types';

/** Writes copy from fixed templates. Offline and deterministic: the same request gives the same draft. */
export class TemplateGenerator implements CampaignGenerator {
  async generate({ brief, target, variant }: DraftRequest): Promise<Draft> {
    return { content: this.write(brief, target, variant), generatedBy: 'template' };
  }

  private write(brief: Brief, target: DraftRequest['target'], variant: number): AssetContent {
    switch (target.kind) {
      case 'ad':
        return { kind: 'ad', channel: target.channel, fields: writeAd(target.channel, brief, variant) };
      case 'landing_page':
        return writeLandingPage(brief, variant);
      case 'registration_form':
        return writeRegistrationForm(brief, variant);
    }
  }
}

/**
 * Each entry of `wordings` is one alternative, given as versions from longest to shortest.
 * `variant` picks the alternative; the first version that fits the limit is used.
 */
function choose(variant: number, maxChars: number, wordings: string[][]): string {
  const versions = wordings[variant % wordings.length]!;
  const fitting = versions.find((text) => countChars(text) <= maxChars);
  if (fitting === undefined) throw new Error(`No template fits ${maxChars} characters: ${versions.at(-1)}`);
  return fitting;
}

function facts(brief: Brief) {
  const program = PROGRAMS[brief.program];
  const event = EVENT_TYPES[brief.eventType];
  return {
    title: brief.title,
    program,
    short: program.shortName,
    event: event.label.toLowerCase(),
    Event: event.label,
    ShortEvent: event.shortLabel,
    date: shortDate(brief.startsAt),
    when: longDate(brief),
    place: event.inPerson ? 'on campus' : 'online',
  };
}

type FieldWriter = (maxChars: number) => string;

function writeAd(channel: ChannelId, brief: Brief, variant: number): Record<string, string> {
  const writers = adWriters(channel, brief, variant);
  return Object.fromEntries(CHANNELS[channel].copyFields.map(({ key, maxChars }) => [key, writers[key]!(maxChars)]));
}

function adWriters(channel: ChannelId, brief: Brief, variant: number): Record<string, FieldWriter> {
  const { title, program, short, event, Event, ShortEvent, date, when, place } = facts(brief);
  const write = (...wordings: string[][]): FieldWriter => (max) => choose(variant, max, wordings);

  switch (channel) {
    case 'google_search':
      return {
        headline1: write([`${short} ${Event}`, `${short} ${ShortEvent}`, short], [`Explore the ${short}`, short], [`${short}: Meet Faculty`, short]),
        headline2: write([`Free ${ShortEvent} on ${date}`], [`Join Us ${date}`], [`Save Your Spot for ${date}`]),
        headline3: write(['Connected University'], ['Register in Two Minutes'], ['Ask Faculty Your Questions']),
        description1: write(
          [`Meet faculty from the ${program.name} and get your questions answered. Free to attend.`, `Meet ${short} faculty and get your questions answered. Free to attend.`],
          [`See how the ${program.name} works, from coursework to schedule.`],
          [`Hear from faculty and current students of the ${program.name}.`],
        ),
        description2: write(
          [`Join us ${place} on ${date}. Learn about curriculum, cost and how to apply. Register now.`],
          [`One session, all the details: classes, tuition and application steps. Join ${date}.`],
          [`Bring your questions on ${date}. We cover admissions steps, aid and pacing.`],
        ),
      };
    case 'meta':
      return {
        primaryText: write(
          [`Curious about the ${program.name}? Join our free ${event} ${place} on ${date} and talk with faculty.`],
          [`Your questions about the ${program.name}, answered live. Free ${event}, ${date}.`],
          [`Thinking about ${program.field}? Meet the people who teach it at our ${event} on ${date}.`],
        ),
        headline: write([title, `${short} ${ShortEvent}`], [`Meet us ${place} on ${date}`], [`Free ${ShortEvent}: ${date}`]),
      };
    case 'linkedin':
      return {
        introText: write(
          [
            `Planning your next step in ${program.field}? See how the ${program.name} fits around your work. Free ${event} on ${date}.`,
            `Planning your next step in ${program.field}? See how the ${short} fits around your work. Free ${event} on ${date}.`,
          ],
          [`Talk with ${program.name} faculty about curriculum, pacing and applying. Join our ${event} on ${date}.`],
          [`What does the ${program.name} look like week to week? Find out at our free ${event} on ${date}.`],
        ),
        headline: write([title, `${program.name} ${ShortEvent} | ${date}`], [`Explore the ${program.name} on ${date}`], [`${program.name}: live Q&A on ${date}`]),
      };
    case 'retargeting':
      return {
        headline: write([`Still Considering? Join ${date}`], [`${short} ${ShortEvent}`, short], ['Your Questions, Answered Live']),
        description: write(
          [`You looked at the ${program.name}. Meet the faculty on ${date} and get the details.`, `You looked at the ${short}. Meet the faculty on ${date} and get the details.`],
          [`Pick up where you left off. Free ${event} on ${date}.`],
          [`One hour with ${short} faculty on ${date}. Bring your questions.`],
        ),
      };
    case 'organic_social':
      return {
        post: write(
          [
            `Mark your calendar: ${title} is on ${when}. Meet ${program.name} faculty, hear from students and ask anything. Know someone who should be there? Tag them.`,
            `Mark your calendar: our ${program.name} ${event} is on ${when}. Meet faculty, hear from students and ask anything.`,
          ],
          [`What would you ask a ${program.name} professor? Bring it to our ${event} on ${when}. Free and open to all.`],
          [`Considering ${program.field}? Join the ${program.name} team ${place} on ${when}. Link in bio to register.`],
        ),
      };
    case 'email':
      return {
        subject: write([`You're invited: ${title}`, `You're invited: ${short} ${ShortEvent}`], [`${short} ${ShortEvent} on ${date}`], [`Questions about the ${short}? Join us ${date}`]),
        preheader: write([`Meet faculty and get your questions answered on ${date}.`], [`Free ${event} ${place}. Register in two minutes.`], ['Curriculum, tuition and how to apply, in one session.']),
        body: write(
          [
            [
              'Hello,',
              `You asked to hear about the ${program.name} at Connected University. We would like to invite you to ${title}, ${place} on ${when}.`,
              `What we will cover:\n${program.highlights.map((h) => `- ${h}`).join('\n')}`,
              'Attendance is free, and there is plenty of time for questions.',
              'Connected University Admissions\nadmissions@example.edu',
            ].join('\n\n'),
          ],
          [
            [
              'Hello,',
              `Choosing a program takes more than a brochure. On ${when}, ${program.name} faculty will walk through the coursework and take your questions live.`,
              'Register using the button below. If you cannot make it, reply and we will suggest another date.',
              'Connected University Admissions\nadmissions@example.edu',
            ].join('\n\n'),
          ],
        ),
      };
  }
}

function writeLandingPage(brief: Brief, variant: number): AssetContent {
  const { title, program, event, place, when, date } = facts(brief);
  const write = (max: number, ...wordings: string[][]) => choose(variant, max, wordings);
  return {
    kind: 'landing_page',
    headline: write(LANDING_PAGE_LIMITS.headline, [title, `${program.name}: free ${event}`], [`Get to know the ${program.name}`], [`Meet the ${program.name} faculty on ${date}`]),
    subheadline: write(LANDING_PAGE_LIMITS.subheadline, [`A free ${event} ${place}. ${when}.`], [`Join us ${place} on ${when}. Free to attend.`]),
    body: write(
      5000,
      [`Join Connected University faculty and current students for a closer look at the ${program.name}. You will see how the program is structured, what a typical week looks like and how to apply.\n\nWho it is for: ${brief.audience}.`],
      [`Bring your questions about the ${program.name}. We will cover coursework, schedule, tuition and financial aid, then open the floor.\n\nWho it is for: ${brief.audience}.`],
    ),
    bullets: [...program.highlights, 'Live Q&A with faculty and admissions staff'],
    ctaLabel: write(LANDING_PAGE_LIMITS.ctaLabel, ['Save my spot'], ['Register for free'], ['Reserve a place']),
  };
}

function writeRegistrationForm(brief: Brief, variant: number): AssetContent {
  const { title, program, event, when } = facts(brief);
  const write = (...wordings: string[][]) => choose(variant, 5000, wordings);
  return {
    kind: 'registration_form',
    title: write([`Register for ${title}`], [`Join the ${program.name} ${event}`], ['Reserve your place']),
    intro: write([`${when}. It takes about two minutes.`], [`Tell us a little about yourself and we will send your ${event} details.`]),
    fields: [
      { id: 'full_name', type: 'text', label: 'Full name', required: true },
      { id: 'email', type: 'email', label: 'Email address', required: true },
      { id: 'phone', type: 'tel', label: 'Phone number (optional)', required: false },
      { id: 'start_term', type: 'select', label: 'When do you hope to start?', required: true, options: ['Next term', 'Within a year', 'Just exploring'] },
      {
        id: 'email_consent',
        type: 'email_consent',
        label: 'I agree to receive emails from Connected University about this event and related programs. I can unsubscribe at any time.',
        required: true,
      },
    ],
    submitLabel: write(['Complete registration'], ['Register'], ['Save my spot']),
  };
}
