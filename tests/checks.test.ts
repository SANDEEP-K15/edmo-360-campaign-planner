import { describe, expect, it } from 'vitest';
import { runChecks } from '@/lib/checks';
import { CLAIM_RULES, checkProhibitedClaims } from '@/lib/checks/prohibited-claims';
import { CHANNELS, CHANNEL_IDS } from '@/lib/domain/channels';
import type { AdContent, RegistrationFormContent } from '@/lib/domain/schemas';

const googleAd = (fields: Partial<Record<string, string>> = {}): AdContent => ({
  kind: 'ad',
  channel: 'google_search',
  fields: {
    headline1: 'Online MBA Webinar',
    headline2: 'Join Us Jan 14',
    headline3: 'Connected University',
    description1: 'Meet faculty and ask questions.',
    description2: 'Free to attend. Register now.',
    ...fields,
  } as Record<string, string>,
});

const form = (fields: RegistrationFormContent['fields']): RegistrationFormContent => ({
  kind: 'registration_form',
  title: 'Register',
  intro: 'It takes two minutes.',
  submitLabel: 'Register',
  fields,
});
const emailField = { id: 'email', type: 'email', label: 'Email address', required: true } as const;
const consentField = { id: 'consent', type: 'email_consent', label: 'I agree to receive emails.', required: true } as const;

const claimsIn = (text: string) => checkProhibitedClaims([{ path: 'x', label: 'Text', text }]);

describe('character limits', () => {
  it('allows a 30-character Google headline and blocks 31', () => {
    expect(runChecks(googleAd({ headline1: 'a'.repeat(30) }))).toEqual([]);
    expect(runChecks(googleAd({ headline1: 'a'.repeat(31) }))).toMatchObject([{ code: 'TOO_LONG', path: 'headline1' }]);
  });

  it('allows a 90-character Google description and blocks 91', () => {
    expect(runChecks(googleAd({ description2: 'a'.repeat(90) }))).toEqual([]);
    expect(runChecks(googleAd({ description2: 'a'.repeat(91) }))).toMatchObject([{ code: 'TOO_LONG', path: 'description2' }]);
  });

  it.each(CHANNEL_IDS)('enforces every limit configured for %s', (channel) => {
    for (const { key, maxChars } of CHANNELS[channel].copyFields) {
      const fields = Object.fromEntries(CHANNELS[channel].copyFields.map((f) => [f.key, 'ok']));
      const issues = runChecks({ kind: 'ad', channel, fields: { ...fields, [key]: 'a'.repeat(maxChars + 1) } });
      expect(issues).toMatchObject([{ code: 'TOO_LONG', path: key }]);
    }
  });

  it('counts an emoji as one character', () => {
    expect(runChecks(googleAd({ headline1: '🎓'.repeat(30) }))).toEqual([]);
  });

  it('blocks empty copy', () => {
    expect(runChecks(googleAd({ headline1: '   ' }))).toMatchObject([{ code: 'EMPTY', path: 'headline1' }]);
  });
});

describe('prohibited claims', () => {
  it.each(CLAIM_RULES.flatMap((rule) => rule.examples.map((example) => [example])))('blocks its own documented example: %s', (text) => {
    expect(claimsIn(text)).not.toEqual([]);
  });

  it.each([
    'GUARANTEED ADMISSION for all attendees',
    'We guarantee your admission',
    'Admission guaranteed!',
    'guar\u200Banteed admission',
    'Guaranteed-admission webinar',
    'You\u2019ll be accepted',
    '100 percent acceptance rate',
    'Guaranteed salary after graduation',
    'You will land a great job',
    'You will earn over $90,000',
  ])('blocks: %s', (text) => {
    expect(claimsIn(text)).not.toEqual([]);
  });

  it.each([
    'Admission is not guaranteed.',
    'Attendance does not guarantee admission.',
    "We can't guarantee a job, but our coaches will help.",
    'Admission cannot be guaranteed.',
    'Learn how admission works and which careers graduates pursue.',
    'You will get a clear picture of the program.',
    'Meet the admissions team and ask about scholarships.',
  ])('allows honest wording: %s', (text) => {
    expect(claimsIn(text)).toEqual([]);
  });

  it('finds claims anywhere in an asset, including form labels', () => {
    const issues = runChecks(form([emailField, { ...consentField, label: 'Email me about guaranteed admission' }]));
    expect(issues).toMatchObject([{ code: 'PROHIBITED_CLAIM', path: 'fields.consent' }]);
  });
});

describe('registration form', () => {
  it('blocks a form with no email-consent field', () => {
    expect(runChecks(form([emailField]))).toMatchObject([{ code: 'MISSING_EMAIL_CONSENT' }]);
  });

  it('does not accept a consent field that never mentions email', () => {
    expect(runChecks(form([emailField, { ...consentField, label: 'I agree' }]))).toMatchObject([{ code: 'MISSING_EMAIL_CONSENT' }]);
  });

  it('passes with an email field and email consent', () => {
    expect(runChecks(form([emailField, consentField]))).toEqual([]);
  });
});
