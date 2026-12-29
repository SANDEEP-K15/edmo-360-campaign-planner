import type { RegistrationFormContent } from '@/lib/domain/schemas';
import type { CheckIssue } from './types';

const AGREES = /\b(?:agree|consent|yes|opt in|subscribe|allow|permission|may (?:email|contact)|sign me up|(?:email|contact|send) me|(?:want|like|happy) to (?:get|receive|hear))\b/i;
const REFUSES = /\b(?:not|never|don['\u2019]t) (?:\w+ ){0,2}(?:want|wish|agree|consent|allow|send|e-?mail|contact|receive|subscribe)\b|\b(?:want|like|wish) to (?:opt out|unsubscribe)\b/i;

/** We may only email people who agreed to it, so the form must ask them to agree, in words that mention email. */
export function checkRegistrationForm(form: RegistrationFormContent): CheckIssue[] {
  const issues: CheckIssue[] = [];
  if (!form.fields.some((field) => field.type === 'email')) {
    issues.push({ code: 'MISSING_EMAIL_FIELD', path: 'fields', message: 'The form has no email address field.' });
  }
  const consent = form.fields.find((field) => field.type === 'email_consent');
  if (!consent) {
    issues.push({ code: 'MISSING_EMAIL_CONSENT', path: 'fields', message: 'The form has no email-consent field. Add one before approving.' });
  } else if (!/\be-?mails?\b/i.test(consent.label)) {
    issues.push({ code: 'MISSING_EMAIL_CONSENT', path: `fields.${consent.id}`, message: 'The consent field must say that it covers email.' });
  } else if (!AGREES.test(consent.label) || REFUSES.test(consent.label)) {
    issues.push({
      code: 'MISSING_EMAIL_CONSENT',
      path: `fields.${consent.id}`,
      message: 'The consent field must have the person agree to receive email, such as "I agree to receive emails".',
    });
  }
  return issues;
}
