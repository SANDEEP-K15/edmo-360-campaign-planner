import { countChars } from '@/lib/domain/channels';
import type { CheckIssue, TextPart } from './types';

/** Every text must be filled in, and stay within its limit where it has one. */
export function checkLengths(parts: TextPart[]): CheckIssue[] {
  return parts.flatMap((part): CheckIssue[] => {
    if (part.text.trim() === '') {
      return [{ code: 'EMPTY', path: part.path, message: `${part.label} is empty.` }];
    }
    const length = countChars(part.text);
    if (part.maxChars !== undefined && length > part.maxChars) {
      return [
        {
          code: 'TOO_LONG',
          path: part.path,
          message: `${part.label} is ${length} characters. The limit is ${part.maxChars}, so remove ${length - part.maxChars}.`,
        },
      ];
    }
    return [];
  });
}
