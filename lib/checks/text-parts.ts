import { CHANNELS, LANDING_PAGE_LIMITS } from '@/lib/domain/channels';
import type { AssetContent } from '@/lib/domain/schemas';
import type { TextPart } from './types';

/** Lists every piece of text in an asset, so no check can overlook a field. */
export function textParts(content: AssetContent): TextPart[] {
  switch (content.kind) {
    case 'ad':
      return CHANNELS[content.channel].copyFields.map(({ key, label, maxChars }) => ({
        path: key,
        label,
        maxChars,
        text: content.fields[key] ?? '',
      }));
    case 'landing_page':
      return [
        { path: 'headline', label: 'Headline', text: content.headline, maxChars: LANDING_PAGE_LIMITS.headline },
        { path: 'subheadline', label: 'Subheadline', text: content.subheadline, maxChars: LANDING_PAGE_LIMITS.subheadline },
        { path: 'body', label: 'Body', text: content.body },
        ...content.bullets.map((text, i) => ({ path: `bullets.${i}`, label: `Bullet ${i + 1}`, text })),
        { path: 'ctaLabel', label: 'Button label', text: content.ctaLabel, maxChars: LANDING_PAGE_LIMITS.ctaLabel },
      ];
    case 'registration_form':
      return [
        { path: 'title', label: 'Form title', text: content.title },
        { path: 'intro', label: 'Introduction', text: content.intro },
        ...content.fields.flatMap((field) => [
          { path: `fields.${field.id}`, label: `Label of "${field.label || field.id}"`, text: field.label },
          ...(field.options ?? []).map((text, i) => ({ path: `fields.${field.id}`, label: `Choice ${i + 1} of "${field.label}"`, text })),
        ]),
        { path: 'submitLabel', label: 'Button label', text: content.submitLabel },
      ];
  }
}
