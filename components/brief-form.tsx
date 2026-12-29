'use client';

import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { ApiError, messageOf } from '@/lib/client/api';
import { DEFAULT_TIMEZONE, EVENT_TYPES, PROGRAMS, TIMEZONES } from '@/lib/domain/catalog';
import { briefSchema, type Brief } from '@/lib/domain/schemas';
import { Button, Field, Notice } from './ui';

/** Inputs hold text. The shared Zod schema turns it into a Brief on submit. */
type Values = Record<keyof Brief, string>;
type FieldErrors = Partial<Record<string, string[]>>;

const EMPTY: Values = {
  eventType: 'webinar',
  program: 'online-mba',
  title: '',
  startsAt: '',
  timezone: DEFAULT_TIMEZONE,
  audience: '',
  registrationGoal: '',
  paidBudget: '',
};

const toValues = (brief: Brief): Values => ({ ...brief, registrationGoal: String(brief.registrationGoal), paidBudget: String(brief.paidBudget) });
const toNumber = (text: string) => (text.trim() === '' ? undefined : Number(text));

function exampleBrief(): Values {
  const inThreeWeeks = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return {
    ...EMPTY,
    title: 'Inside the Online MBA: Meet the Faculty',
    startsAt: `${inThreeWeeks}T18:00`,
    audience: 'Working professionals with three or more years of experience',
    registrationGoal: '120',
    paidBudget: '4000',
  };
}

interface Props {
  initial?: Brief;
  submitLabel: string;
  note?: string;
  onSubmit: (brief: Brief) => Promise<void>;
}

export function BriefForm({ initial, submitLabel, note, onSubmit }: Props) {
  const [values, setValues] = useState<Values>(initial ? toValues(initial) : EMPTY);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    const parsed = briefSchema.safeParse({ ...values, registrationGoal: toNumber(values.registrationGoal), paidBudget: toNumber(values.paidBudget) });
    if (!parsed.success) {
      setFieldErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      if (error instanceof ApiError) setFieldErrors(error.fieldErrors);
      setFormError(messageOf(error));
      setSubmitting(false);
    }
  }

  /** The props every input shares. */
  const bind = (name: keyof Brief) => ({
    id: name,
    name,
    value: values[name],
    'aria-invalid': Boolean(fieldErrors[name]) || undefined,
    className: 'input',
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });

  return (
    <form onSubmit={submit} noValidate className="card max-w-3xl p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="eventType" label="Event type" errors={fieldErrors.eventType}>
          <select {...bind('eventType')}>
            {Object.entries(EVENT_TYPES).map(([id, { label }]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="program" label="Program" errors={fieldErrors.program}>
          <select {...bind('program')}>
            {Object.entries(PROGRAMS).map(([id, { name }]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field id="title" label="Event title" errors={fieldErrors.title}>
            <input type="text" {...bind('title')} />
          </Field>
        </div>
        <Field id="startsAt" label="Date and time" errors={fieldErrors.startsAt}>
          <input type="datetime-local" {...bind('startsAt')} />
        </Field>
        <Field id="timezone" label="Time zone" errors={fieldErrors.timezone}>
          <select {...bind('timezone')}>
            {Object.entries(TIMEZONES).map(([id, label]) => (
              <option key={id} value={id}>
                {label} ({id.split('/')[1]!.replace('_', ' ')})
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field id="audience" label="Target audience" hint="Who should attend" errors={fieldErrors.audience}>
            <textarea rows={2} {...bind('audience')} />
          </Field>
        </div>
        <Field id="registrationGoal" label="Registration goal" errors={fieldErrors.registrationGoal}>
          <input type="number" min={1} inputMode="numeric" {...bind('registrationGoal')} />
        </Field>
        <Field id="paidBudget" label="Paid budget" hint="US dollars" errors={fieldErrors.paidBudget}>
          <input type="number" min={1} inputMode="numeric" {...bind('paidBudget')} />
        </Field>
      </div>
      {formError && (
        <div className="mt-5">
          <Notice tone="bad" title={formError} />
        </div>
      )}
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </Button>
        {!initial && (
          <Button variant="quiet" onClick={() => setValues(exampleBrief())}>
            Fill with an example
          </Button>
        )}
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
    </form>
  );
}
