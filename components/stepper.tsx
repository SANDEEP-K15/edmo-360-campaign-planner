'use client';

export const STEPS = ['brief', 'plan', 'drafts', 'launch'] as const;
export type Step = (typeof STEPS)[number];

const LABELS: Record<Step, string> = { brief: 'Brief', plan: 'Recommendations', drafts: 'Drafts', launch: 'Launch' };

/** Shows where the campaign is. Steps in `available` can be opened; later ones are locked. */
export function Stepper({ current, available, onSelect }: { current: Step; available: Step[]; onSelect?: (step: Step) => void }) {
  return (
    <nav aria-label="Campaign steps" className="mb-8">
      <ol className="grid grid-cols-[1fr_1.9fr_1fr_1fr] gap-2 sm:grid-cols-4">
        {STEPS.map((step, index) => {
          const isCurrent = step === current;
          const isAvailable = available.includes(step);
          return (
            <li key={step}>
              <button
                type="button"
                disabled={!isAvailable}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelect?.(step)}
                className={`w-full border-t-4 pt-2 text-left text-sm font-semibold disabled:cursor-not-allowed ${
                  isCurrent ? 'border-brand text-ink' : isAvailable ? 'border-[#8fc0bf] text-brand hover:border-brand' : 'border-line text-muted'
                }`}
              >
                <span className="hidden sm:inline">{index + 1}. </span>
                <span className="text-xs break-words sm:text-sm">{LABELS[step]}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
