import type { AssetContent } from '@/lib/domain/schemas';
import { checkLengths } from './lengths';
import { checkProhibitedClaims } from './prohibited-claims';
import { checkRegistrationForm } from './registration-form';
import { textParts } from './text-parts';
import type { CheckIssue } from './types';

export type { CheckCode, CheckIssue } from './types';

/**
 * The compliance gate. An empty result means the asset may be approved.
 * The service calls this before every approval; the editor calls the same function
 * for live feedback, so the two cannot disagree.
 */
export function runChecks(content: AssetContent): CheckIssue[] {
  const parts = textParts(content);
  return [
    ...checkLengths(parts),
    ...checkProhibitedClaims(parts),
    ...(content.kind === 'registration_form' ? checkRegistrationForm(content) : []),
  ];
}
