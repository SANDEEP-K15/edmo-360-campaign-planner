'use client';

import { useState } from 'react';
import { runChecks, type CheckIssue } from '@/lib/checks';
import { CHANNELS, LANDING_PAGE_LIMITS, countChars } from '@/lib/domain/channels';
import type { AdContent, AssetContent, FormField, LandingPageContent, RegistrationFormContent } from '@/lib/domain/schemas';
import { Button, Field, Notice } from './ui';

/**
 * Edits any asset. Runs the server's own checks while typing, for feedback only:
 * a draft with problems can be saved, and the server decides whether it can be approved.
 */
export function AssetEditor({ content, saving, onSave, onCancel }: { content: AssetContent; saving: boolean; onSave: (content: AssetContent) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(content);
  const issues = runChecks(draft);
  const unchanged = JSON.stringify(draft) === JSON.stringify(content);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(draft);
      }}
    >
      {draft.kind === 'ad' && <AdFields ad={draft} issues={issues} onChange={setDraft} />}
      {draft.kind === 'landing_page' && <LandingPageFields page={draft} issues={issues} onChange={setDraft} />}
      {draft.kind === 'registration_form' && <RegistrationFormFields form={draft} issues={issues} onChange={setDraft} />}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || unchanged}>
          {saving ? 'Saving…' : 'Save draft'}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        {issues.length > 0 && <span className="text-sm text-danger">You can save, but not approve, until this is fixed.</span>}
      </div>
    </form>
  );
}

interface EditorProps<T> {
  issues: CheckIssue[];
  onChange: (content: T) => void;
}

function AdFields({ ad, issues, onChange }: EditorProps<AssetContent> & { ad: AdContent }) {
  return CHANNELS[ad.channel].copyFields.map(({ key, label, maxChars, multiline }) => (
    <TextField
      key={key}
      path={key}
      label={label}
      value={ad.fields[key] ?? ''}
      maxChars={maxChars}
      rows={key === 'body' ? 12 : multiline ? 3 : undefined}
      issues={issues}
      onChange={(value) => onChange({ ...ad, fields: { ...ad.fields, [key]: value } })}
    />
  ));
}

function LandingPageFields({ page, issues, onChange }: EditorProps<AssetContent> & { page: LandingPageContent }) {
  const set = (patch: Partial<LandingPageContent>) => onChange({ ...page, ...patch });
  return (
    <>
      <TextField path="headline" label="Headline" value={page.headline} maxChars={LANDING_PAGE_LIMITS.headline} issues={issues} onChange={(headline) => set({ headline })} />
      <TextField path="subheadline" label="Subheadline" value={page.subheadline} maxChars={LANDING_PAGE_LIMITS.subheadline} rows={2} issues={issues} onChange={(subheadline) => set({ subheadline })} />
      <TextField path="body" label="Body" value={page.body} rows={7} issues={issues} onChange={(body) => set({ body })} />
      {page.bullets.map((bullet, i) => (
        <div key={i} className="flex items-end gap-2">
          <div className="grow">
            <TextField path={`bullets.${i}`} label={`Bullet ${i + 1}`} value={bullet} issues={issues} onChange={(value) => set({ bullets: page.bullets.with(i, value) })} />
          </div>
          <Button variant="quiet" aria-label={`Remove bullet ${i + 1}`} onClick={() => set({ bullets: page.bullets.filter((_, index) => index !== i) })}>
            Remove
          </Button>
        </div>
      ))}
      {page.bullets.length < 8 && (
        <Button variant="secondary" onClick={() => set({ bullets: [...page.bullets, ''] })}>
          Add bullet
        </Button>
      )}
      <TextField path="ctaLabel" label="Button label" value={page.ctaLabel} maxChars={LANDING_PAGE_LIMITS.ctaLabel} issues={issues} onChange={(ctaLabel) => set({ ctaLabel })} />
    </>
  );
}

const CONSENT_FIELD: FormField = {
  id: 'email_consent',
  type: 'email_consent',
  label: 'I agree to receive emails from Connected University about this event and related programs. I can unsubscribe at any time.',
  required: true,
};

function RegistrationFormFields({ form, issues, onChange }: EditorProps<AssetContent> & { form: RegistrationFormContent }) {
  const set = (patch: Partial<RegistrationFormContent>) => onChange({ ...form, ...patch });
  const setField = (id: string, patch: Partial<FormField>) => set({ fields: form.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const formIssues = issues.filter((issue) => issue.path === 'fields');
  const hasConsent = form.fields.some((f) => f.type === 'email_consent');
  return (
    <>
      <TextField path="title" label="Form title" value={form.title} issues={issues} onChange={(title) => set({ title })} />
      <TextField path="intro" label="Introduction" value={form.intro} rows={2} issues={issues} onChange={(intro) => set({ intro })} />
      <fieldset className="space-y-4 rounded-lg border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Form fields</legend>
        {form.fields.map((field) => (
          <div key={field.id} className="space-y-1">
            <TextField
              path={`fields.${field.id}`}
              label={FIELD_TYPE_LABELS[field.type]}
              value={field.label}
              rows={field.type === 'email_consent' ? 3 : undefined}
              issues={issues}
              onChange={(label) => setField(field.id, { label })}
            />
            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={field.required} onChange={(e) => setField(field.id, { required: e.target.checked })} className="size-4 accent-brand" />
                Required
              </label>
              <Button variant="quiet" aria-label={`Remove ${field.label}`} onClick={() => set({ fields: form.fields.filter((f) => f.id !== field.id) })}>
                Remove
              </Button>
            </div>
          </div>
        ))}
        {formIssues.length > 0 && <Notice tone="bad" items={formIssues.map((issue) => issue.message)} />}
        <div className="flex flex-wrap gap-2">
          {!hasConsent && (
            <Button variant="secondary" onClick={() => set({ fields: [...form.fields, CONSENT_FIELD] })}>
              Add email consent
            </Button>
          )}
          {form.fields.length < 15 && (
            <Button variant="secondary" onClick={() => set({ fields: [...form.fields, { id: `question_${Date.now()}`, type: 'text', label: 'New question', required: false }] })}>
              Add question
            </Button>
          )}
        </div>
      </fieldset>
      <TextField path="submitLabel" label="Button label" value={form.submitLabel} issues={issues} onChange={(submitLabel) => set({ submitLabel })} />
    </>
  );
}

const FIELD_TYPE_LABELS: Record<FormField['type'], string> = {
  text: 'Text question',
  email: 'Email address field',
  tel: 'Phone field',
  select: 'Multiple choice question',
  email_consent: 'Email consent',
};

interface TextFieldProps {
  path: string;
  label: string;
  value: string;
  maxChars?: number;
  /** Set for a multi-line box. */
  rows?: number;
  issues: CheckIssue[];
  onChange: (value: string) => void;
}

function TextField({ path, label, value, maxChars, rows, issues, onChange }: TextFieldProps) {
  const mine = issues.filter((issue) => issue.path === path).map((issue) => issue.message);
  const length = countChars(value);
  const over = maxChars !== undefined && length > maxChars;
  const shared = {
    id: `edit-${path}`,
    value,
    'aria-invalid': mine.length > 0 || undefined,
    className: 'input',
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <Field
      id={shared.id}
      label={label}
      errors={mine}
      hint={maxChars !== undefined && <span className={`tabular-nums ${over ? 'font-semibold text-danger' : ''}`}>{length} / {maxChars}</span>}
    >
      {rows ? <textarea rows={rows} {...shared} /> : <input type="text" {...shared} />}
    </Field>
  );
}
