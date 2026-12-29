export type CheckCode = 'TOO_LONG' | 'EMPTY' | 'PROHIBITED_CLAIM' | 'MISSING_EMAIL_FIELD' | 'MISSING_EMAIL_CONSENT';

export interface CheckIssue {
  code: CheckCode;
  /** Which part of the asset the issue belongs to, e.g. "headline1" or "bullets.0". */
  path: string;
  message: string;
}

/** One piece of user-visible text inside an asset. */
export interface TextPart {
  path: string;
  label: string;
  text: string;
  maxChars?: number;
}
