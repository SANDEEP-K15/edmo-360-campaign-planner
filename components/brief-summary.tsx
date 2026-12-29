import { money } from '@/lib/client/format';
import { EVENT_TYPES, PROGRAMS } from '@/lib/domain/catalog';
import { longDate } from '@/lib/domain/dates';
import type { Brief } from '@/lib/domain/schemas';

/** The brief once the plan is approved and it can no longer change. */
export function BriefSummary({ brief }: { brief: Brief }) {
  const rows = [
    ['Event', `${EVENT_TYPES[brief.eventType].label} for ${PROGRAMS[brief.program].name}`],
    ['When', longDate(brief)],
    ['Audience', brief.audience],
    ['Registration goal', String(brief.registrationGoal)],
    ['Paid budget', money(brief.paidBudget)],
  ];
  return (
    <div className="card max-w-3xl p-6 sm:p-8">
      <p className="mb-4 text-sm text-muted">The brief was locked when the plan was approved.</p>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
