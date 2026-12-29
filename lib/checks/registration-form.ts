import type { RegistrationFormContent } from '@/lib/domain/schemas';
import type { CheckIssue } from './types';

/** We may only email people who agreed to it, so the form must ask, in words that mention email. */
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
  }
  return issues;
}
