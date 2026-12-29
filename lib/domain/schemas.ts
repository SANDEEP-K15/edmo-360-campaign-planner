import { z } from 'zod';
import { CHANNELS, CHANNEL_IDS } from './channels';
import { DEFAULT_TIMEZONE, EVENT_TYPE_IDS, PROGRAM_IDS, TIMEZONE_IDS } from './catalog';
import { isValidLocalDateTime } from './dates';

/** Zod schemas for everything that enters the system. Domain types are inferred from these. */

/**
 * Removes control characters and broken Unicode, which people paste without seeing.
 * Postgres cannot store some of them, so they would otherwise fail on save.
 */
const cleanText = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]|\p{Surrogate}/gu, '');

const MAX_BUDGET = 1_000_000;
const dollars = z
  .number('Enter a dollar amount')
  .int('Use whole dollars')
  .min(0, 'Budget cannot be negative')
  .max(MAX_BUDGET, 'Budget cannot exceed $1,000,000');

export const briefSchema = z.strictObject({
  eventType: z.enum(EVENT_TYPE_IDS, 'Choose an event type'),
  program: z.enum(PROGRAM_IDS, 'Choose a program'),
  title: z.string().overwrite(cleanText).trim().min(3, 'Enter a title of at least 3 characters').max(120, 'Keep the title to 120 characters'),
  /** Wall-clock time at the event, e.g. "2027-01-14T18:00". Read together with `timezone`. */
  startsAt: z.string().refine(isValidLocalDateTime, 'Choose a valid date and time'),
  timezone: z.enum(TIMEZONE_IDS).default(DEFAULT_TIMEZONE),
  audience: z.string().overwrite(cleanText).trim().min(3, 'Describe who this event is for').max(300, 'Keep the audience to 300 characters'),
  registrationGoal: z.number('Enter a registration goal').int('Use a whole number').min(1, 'Goal must be at least 1').max(100_000, 'Goal cannot exceed 100,000'),
  paidBudget: dollars.min(1, 'Budget must be at least $1'),
});
export type Brief = z.infer<typeof briefSchema>;

const text = z.string().overwrite(cleanText).max(5000, 'Text is too long');

export const FORM_FIELD_TYPES = ['text', 'email', 'tel', 'select', 'email_consent'] as const;

const formFieldSchema = z.strictObject({
  id: z.string().overwrite(cleanText).min(1).max(60),
  type: z.enum(FORM_FIELD_TYPES),
  label: text,
  required: z.boolean(),
  options: z.array(text).max(20).optional(),
});
export type FormField = z.infer<typeof formFieldSchema>;

const adContentSchema = z
  .strictObject({
    kind: z.literal('ad'),
    channel: z.enum(CHANNEL_IDS),
    fields: z.record(z.string(), text),
  })
  .superRefine((ad, ctx) => {
    const expected = CHANNELS[ad.channel].copyFields.map((f) => f.key);
    const unknown = Object.keys(ad.fields).filter((key) => !expected.includes(key));
    const missing = expected.filter((key) => !(key in ad.fields));
    if (unknown.length || missing.length) {
      ctx.addIssue({ code: 'custom', path: ['fields'], message: `Expected exactly these fields: ${expected.join(', ')}` });
    }
  });

const landingPageContentSchema = z.strictObject({
  kind: z.literal('landing_page'),
  headline: text,
  subheadline: text,
  body: text,
  bullets: z.array(text).max(8),
  ctaLabel: text,
});

const registrationFormContentSchema = z.strictObject({
  kind: z.literal('registration_form'),
  title: text,
  intro: text,
  fields: z.array(formFieldSchema).max(15).refine((fields) => new Set(fields.map((f) => f.id)).size === fields.length, 'Field ids must be unique'),
  submitLabel: text,
});

/**
 * Checks shape only. Copy that breaks a compliance rule is still a valid draft:
 * it can be saved and worked on, and lib/checks blocks its approval.
 */
export const assetContentSchema = z.discriminatedUnion('kind', [adContentSchema, landingPageContentSchema, registrationFormContentSchema]);
export type AssetContent = z.infer<typeof assetContentSchema>;
export type AdContent = z.infer<typeof adContentSchema>;
export type LandingPageContent = z.infer<typeof landingPageContentSchema>;
export type RegistrationFormContent = z.infer<typeof registrationFormContentSchema>;

/* Request bodies. `version` and `revision` say what the user was looking at when they acted. */

export const updateOptionSchema = z
  .strictObject({ budget: dollars.optional(), selected: z.boolean().optional() })
  .refine((patch) => patch.budget !== undefined || patch.selected !== undefined, 'Send a budget or a selection');
export type OptionPatch = z.infer<typeof updateOptionSchema>;

export const approvePlanSchema = z.strictObject({ version: z.number().int() });
export const editAssetSchema = z.strictObject({ revision: z.number().int(), content: assetContentSchema });
export const assetRevisionSchema = z.strictObject({ revision: z.number().int() });
export const launchSchema = z.strictObject({
  confirm: z.literal(true, 'Launching needs an explicit confirmation'),
  version: z.number().int(),
});
export const signInSchema = z.strictObject({ userId: z.string() });
export const chatSchema = z.strictObject({
  message: z.string().trim().min(1, 'Type a message').max(500, 'Keep messages to 500 characters'),
  campaignId: z.string().optional(),
});
