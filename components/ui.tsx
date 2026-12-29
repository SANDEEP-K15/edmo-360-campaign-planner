import type { ButtonHTMLAttributes, ReactNode } from 'react';

const BUTTONS = {
  primary: 'bg-brand text-white hover:bg-brand-dark disabled:bg-[#c3cbd3] disabled:text-[#46525e]',
  secondary: 'border border-[#b9c2cb] bg-white text-ink hover:bg-canvas disabled:text-[#8d99a6]',
  quiet: 'text-brand hover:bg-brand-soft disabled:text-[#8d99a6]',
};

export const buttonClass = (variant: keyof typeof BUTTONS = 'primary') =>
  `inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed ${BUTTONS[variant]}`;

export function Button({ variant, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTONS }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

const TONES = {
  neutral: 'bg-[#e8ecf0] text-ink',
  good: 'bg-brand-soft text-brand-dark',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-danger-soft text-danger',
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}

/** A block of messages. `bad` is announced by screen readers as soon as it appears. */
export function Notice({ tone, title, items = [], children }: { tone: Tone; title?: string; items?: string[]; children?: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : undefined} className={`rounded-lg px-4 py-3 text-sm ${TONES[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      {items.length > 0 && (
        <ul className="list-disc pl-5">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}

export function Field({ id, label, hint, errors = [], children }: { id: string; label: string; hint?: ReactNode; errors?: string[]; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      {children}
      {errors.map((error) => (
        <p key={error} className="mt-1 text-sm text-danger">
          {error}
        </p>
      ))}
    </div>
  );
}

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl">{title}</h1>
      {children}
    </div>
  );
}
