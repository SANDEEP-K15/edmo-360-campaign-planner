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
    'We ensure your admission',
    'Get admitted today',
    'You are sure to be admitted',
    'You will be offered admission',
    'You will get into the program',
    'No one is rejected',
    'Guaranteed spot in the MBA',
    'Guaranteed entry',
    'Your admission is certain',
    'This program ensures you get a job',
    '100% of graduates get jobs',
    'All graduates are hired',
    'Land your dream job',
    'Increase your salary by 50%',
    'Earn $120,000 after graduating',
    '100% guaranteed',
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
    'We do not promise admission or a job.',
    'Neither admission nor a job is guaranteed.',
    'Attending does not mean you will be admitted.',
    'Learn how to get admitted and how to land your dream job.',
    'We promise a lively talk about careers.',
    'Secure your spot at the webinar.',
    'Guaranteed entry to the webinar for everyone who registers.',
    'You will receive admission tips from our advisors.',
    'Everyone is in the room by 6 PM.',
    'Find a job fair near you.',
    'All students get career coaching.',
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

  it.each(['I do not want email', 'We will never email you', 'I don\u2019t agree to receive emails', 'I would like to opt out of email', 'Email'])('does not accept a consent field that asks for no agreement: %s', (label) => {
    expect(runChecks(form([emailField, { ...consentField, label }]))).toMatchObject([{ code: 'MISSING_EMAIL_CONSENT', path: 'fields.consent' }]);
  });

  it.each(['Yes, email me about this event', 'I consent to email updates and can opt out at any time', 'I agree to receive emails. We will never share your address.'])('accepts agreement in other words: %s', (label) => {
    expect(runChecks(form([emailField, { ...consentField, label }]))).toEqual([]);
  });

  it('passes with an email field and email consent', () => {
    expect(runChecks(form([emailField, consentField]))).toEqual([]);
  });
});
