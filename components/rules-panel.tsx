import { CLAIM_RULES } from '@/lib/checks/prohibited-claims';
import { CHANNELS } from '@/lib/domain/channels';

/** Shows the rules the server enforces, read from the same configuration. */
export function RulesPanel() {
  return (
    <details className="card px-5 py-3">
      <summary className="font-semibold">What blocks an approval</summary>
      <div className="mt-3 grid gap-6 pb-2 text-sm md:grid-cols-2">
        <section>
          <h3 className="mb-2">Promises we cannot make</h3>
          <ul className="space-y-2">
            {CLAIM_RULES.map((rule) => (
              <li key={rule.id}>
                <span className="font-semibold">{rule.label}</span>
                <span className="block text-muted">Such as {rule.examples.map((example) => `“${example}”`).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2">Character limits</h3>
          <ul className="space-y-1">
            {Object.entries(CHANNELS).map(([id, channel]) => (
              <li key={id}>
                <span className="font-semibold">{channel.name}: </span>
                <span className="text-muted">{channel.copyFields.map((f) => `${f.label.toLowerCase()} ${f.maxChars}`).join(', ')}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-4 mb-1">Registration form</h3>
          <p className="text-muted">Must ask for an email address and for consent to receive email.</p>
        </section>
      </div>
    </details>
  );
}
