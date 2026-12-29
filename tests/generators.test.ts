import { afterEach, describe, expect, it, vi } from 'vitest';
import { runChecks } from '@/lib/checks';
import { EVENT_TYPE_IDS, PROGRAM_IDS } from '@/lib/domain/catalog';
import { CHANNEL_IDS } from '@/lib/domain/channels';
import { createGenerator } from '@/lib/generators';
import { LLMGenerator, type AskModel } from '@/lib/generators/llm-generator';
import { TemplateGenerator } from '@/lib/generators/template-generator';
import type { DraftTarget } from '@/lib/generators/types';
import { makeBrief } from './helpers';

const TARGETS: DraftTarget[] = [...CHANNEL_IDS.map((channel) => ({ kind: 'ad', channel }) as const), { kind: 'landing_page' }, { kind: 'registration_form' }];
const templates = new TemplateGenerator();
const model = (answer: unknown) => new LLMGenerator((async () => answer) as unknown as AskModel, templates);

describe('TemplateGenerator', () => {
  it('writes drafts that pass every check, for every program, event, asset and variant', async () => {
    for (const title of ['Short', 'x'.repeat(120)]) {
      for (const program of PROGRAM_IDS) {
        for (const eventType of EVENT_TYPE_IDS) {
          for (const target of TARGETS) {
            for (const variant of [0, 1, 2]) {
              const { content } = await templates.generate({ brief: makeBrief({ title, program, eventType, startsAt: '2099-09-30T12:30' }), target, variant });
              expect(runChecks(content), `${program} ${eventType} ${JSON.stringify(target)} v${variant}`).toEqual([]);
            }
          }
        }
      }
    }
  });

  it('is deterministic', async () => {
    const request = { brief: makeBrief(), target: { kind: 'landing_page' }, variant: 1 } as const;
    expect(await templates.generate(request)).toEqual(await templates.generate(request));
  });
});

describe('LLMGenerator', () => {
  const request = { brief: makeBrief(), target: { kind: 'ad', channel: 'meta' }, variant: 0 } as const;

  it('uses the model output when it passes the checks', async () => {
    const draft = await model({ primaryText: 'Meet our faculty.', headline: 'Online MBA webinar' }).generate(request);
    expect(draft).toMatchObject({ generatedBy: 'llm', content: { fields: { headline: 'Online MBA webinar' } } });
  });

  it('falls back to the template, with a note, when the model breaks a rule', async () => {
    const draft = await model({ primaryText: 'Guaranteed admission!', headline: 'Join' }).generate(request);
    expect(draft).toMatchObject({ generatedBy: 'template', note: expect.stringContaining('failed a check') });
  });

  it('falls back to the template when the call fails', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = new LLMGenerator(() => Promise.reject(new Error('offline')), templates);
    expect(await broken.generate(request)).toMatchObject({ generatedBy: 'template', note: expect.stringContaining('unavailable') });
    quiet.mockRestore();
  });

  it('never lets the model decide the form fields', async () => {
    const { content } = await model({ title: 'Join', intro: 'Hello.', submitLabel: 'Go', fields: [] }).generate({ ...request, target: { kind: 'registration_form' } });
    expect(content.kind === 'registration_form' && content.fields.some((f) => f.type === 'email_consent')).toBe(true);
  });
});

describe('createGenerator', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses templates unless a key is set', () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    expect(createGenerator()).toBeInstanceOf(TemplateGenerator);
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    expect(createGenerator()).toBeInstanceOf(LLMGenerator);
  });
});
