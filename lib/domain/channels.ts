/**
 * The one place to tune a channel: its cost per registration (CPR) and its copy limits.
 *
 * CPRs are planning assumptions in US dollars, not measured results (see README, "Research").
 * They are copied onto each option when a plan is generated, so changing a number here
 * affects new plans only and never rewrites one that was already approved.
 */

export const CHANNEL_IDS = ['meta', 'linkedin', 'google_search', 'retargeting', 'organic_social', 'email'] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];

export interface CopyField {
  key: string;
  label: string;
  maxChars: number;
  multiline?: boolean;
}

export interface Channel {
  name: string;
  /** Paid channels need a budget to run at all; owned channels can go out at $0. */
  kind: 'paid' | 'owned';
  costPerRegistration: number;
  budgetCovers: string;
  copyFields: CopyField[];
}

export const CHANNELS: Record<ChannelId, Channel> = {
  meta: {
    name: 'Meta',
    kind: 'paid',
    costPerRegistration: 32,
    budgetCovers: 'Facebook and Instagram media',
    // Recommended lengths before feed placements truncate the copy.
    copyFields: [
      { key: 'primaryText', label: 'Primary text', maxChars: 125, multiline: true },
      { key: 'headline', label: 'Headline', maxChars: 40 },
    ],
  },
  linkedin: {
    name: 'LinkedIn',
    kind: 'paid',
    costPerRegistration: 64,
    budgetCovers: 'Sponsored content media',
    // LinkedIn accepts more, but truncates past these lengths.
    copyFields: [
      { key: 'introText', label: 'Introductory text', maxChars: 150, multiline: true },
      { key: 'headline', label: 'Headline', maxChars: 70 },
    ],
  },
  google_search: {
    name: 'Google Search',
    kind: 'paid',
    costPerRegistration: 55,
    budgetCovers: 'Search clicks',
    // Hard platform limits for responsive search ads.
    copyFields: [
      { key: 'headline1', label: 'Headline 1', maxChars: 30 },
      { key: 'headline2', label: 'Headline 2', maxChars: 30 },
      { key: 'headline3', label: 'Headline 3', maxChars: 30 },
      { key: 'description1', label: 'Description 1', maxChars: 90, multiline: true },
      { key: 'description2', label: 'Description 2', maxChars: 90, multiline: true },
    ],
  },
  retargeting: {
    name: 'Retargeting',
    kind: 'paid',
    costPerRegistration: 24,
    budgetCovers: 'Display media to past visitors',
    copyFields: [
      { key: 'headline', label: 'Headline', maxChars: 30 },
      { key: 'description', label: 'Description', maxChars: 90, multiline: true },
    ],
  },
  organic_social: {
    name: 'Organic Social',
    kind: 'owned',
    costPerRegistration: 15,
    budgetCovers: 'Creative and scheduling time',
    // One post reused across networks, so the strictest common limit applies.
    copyFields: [{ key: 'post', label: 'Post', maxChars: 280, multiline: true }],
  },
  email: {
    name: 'Email',
    kind: 'owned',
    costPerRegistration: 8,
    budgetCovers: 'List tools and production',
    // Our own house style: subject lines past about 60 characters are cut off in most inboxes.
    copyFields: [
      { key: 'subject', label: 'Subject line', maxChars: 60 },
      { key: 'preheader', label: 'Preview text', maxChars: 90 },
      { key: 'body', label: 'Body', maxChars: 1500, multiline: true },
    ],
  },
};

export const LANDING_PAGE_LIMITS = { headline: 80, subheadline: 160, ctaLabel: 30 } as const;

/** Counts characters the way a person would, so an emoji is one character and not two. */
export function countChars(text: string): number {
  return Array.from(text).length;
}
