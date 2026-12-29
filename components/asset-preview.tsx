import type { AdContent, AssetContent, FormField } from '@/lib/domain/schemas';

/** Shows an asset roughly as the audience would see it. */
export function AssetPreview({ content }: { content: AssetContent }) {
  switch (content.kind) {
    case 'ad':
      return <AdPreview ad={content} />;
    case 'landing_page':
      return (
        <div className="space-y-3 rounded-lg border border-line p-5 break-words">
          <h3 className="text-xl">{content.headline}</h3>
          <p className="text-muted">{content.subheadline}</p>
          <p className="text-sm whitespace-pre-line">{content.body}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {content.bullets.map((bullet, i) => (
              <li key={i}>{bullet}</li>
            ))}
          </ul>
          <MockButton label={content.ctaLabel} />
        </div>
      );
    case 'registration_form':
      return (
        <div className="space-y-3 rounded-lg border border-line p-5 break-words">
          <h3 className="text-xl">{content.title}</h3>
          <p className="text-sm text-muted">{content.intro}</p>
          {content.fields.map((field) => (
            <FormFieldPreview key={field.id} field={field} />
          ))}
          <MockButton label={content.submitLabel} />
        </div>
      );
  }
}

function AdPreview({ ad: { channel, fields } }: { ad: AdContent }) {
  switch (channel) {
    case 'google_search':
      return (
        <div className="rounded-lg border border-line p-4 break-words">
          <p className="text-xs text-muted">Sponsored · connected.example.edu</p>
          <p className="my-1 text-lg leading-snug text-[#1a4fb4]">{[fields.headline1, fields.headline2, fields.headline3].join(' | ')}</p>
          <p className="text-sm">
            {fields.description1} {fields.description2}
          </p>
        </div>
      );
    case 'email':
      return (
        <div className="rounded-lg border border-line break-words">
          <div className="border-b border-line p-4">
            <p className="font-semibold">{fields.subject}</p>
            <p className="text-sm text-muted">{fields.preheader}</p>
          </div>
          <p className="p-4 text-sm whitespace-pre-line">{fields.body}</p>
        </div>
      );
    case 'retargeting':
      return (
        <div className="rounded-lg border border-line p-4 break-words">
          <p className="text-xs text-muted">Display ad · connected.example.edu</p>
          <p className="my-1 text-lg font-semibold">{fields.headline}</p>
          <p className="text-sm">{fields.description}</p>
        </div>
      );
    default:
      return (
        <div className="rounded-lg border border-line p-4 break-words">
          <p className="mb-2 text-sm">
            <span className="font-semibold">Connected University</span>
            <span className="text-muted"> · {channel === 'organic_social' ? 'Post' : 'Sponsored'}</span>
          </p>
          <p className="text-sm whitespace-pre-line">{fields.primaryText ?? fields.introText ?? fields.post}</p>
          {fields.headline && <p className="mt-3 rounded bg-canvas px-3 py-2 font-semibold">{fields.headline}</p>}
        </div>
      );
  }
}

function FormFieldPreview({ field }: { field: FormField }) {
  const required = field.required && <span className="text-muted"> (required)</span>;
  if (field.type === 'email_consent') {
    return (
      <p className="flex gap-2 text-sm">
        <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded border border-[#8d99a6]" />
        <span>
          {field.label}
          {required}
        </span>
      </p>
    );
  }
  return (
    <div className="text-sm">
      <p className="font-semibold">
        {field.label}
        {required}
      </p>
      <div aria-hidden={!field.options} className="mt-1 min-h-9 rounded-lg border border-line bg-canvas px-3 py-1.5 text-muted">
        {field.options?.join(' / ')}
      </div>
    </div>
  );
}

function MockButton({ label }: { label: string }) {
  return <span className="inline-block rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">{label}</span>;
}
