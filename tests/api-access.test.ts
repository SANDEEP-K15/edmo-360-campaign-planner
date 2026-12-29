import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, createSessionToken, readSessionToken } from '@/lib/auth/session';
import { respond } from '@/lib/http/route';
import type { CampaignView } from '@/lib/domain/campaign';
import { advisor, makeBrief, marketer, tempDataFile } from './helpers';

/** Calls the real route handlers, with real cookies and a real file store. */

type Handler = (request: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
const routes = import.meta.glob<Record<string, unknown>>('../app/api/**/route.ts', { eager: true });
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const endpoints = Object.entries(routes)
  .filter(([file]) => !file.includes('/session/'))
  .flatMap(([file, module]) => METHODS.filter((method) => method in module).map((method) => ({ name: `${method} ${file.slice(3, -9)}`, method, handler: module[method] as Handler })));

function call(name: string, options: { token?: string; params?: Record<string, string>; body?: unknown } = {}) {
  const endpoint = endpoints.find((e) => e.name === name);
  if (!endpoint) throw new Error(`No such endpoint: ${name}`);
  const request = new NextRequest('http://localhost/api', {
    method: endpoint.method,
    headers: options.token ? { cookie: `${SESSION_COOKIE}=${options.token}` } : {},
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return endpoint.handler(request, { params: Promise.resolve(options.params ?? {}) });
}

beforeAll(() => {
  vi.stubEnv('DATA_FILE', tempDataFile());
  vi.stubEnv('DATABASE_URL', '');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
});

describe('role access', () => {
  it('finds every planner endpoint', () => {
    expect(endpoints.length).toBeGreaterThanOrEqual(12);
  });

  it.each(endpoints)('$name returns 403 for an admissions advisor', async ({ name }) => {
    const response = await call(name, { token: createSessionToken(advisor.id), params: { id: 'x', assetId: 'x', optionId: 'x' } });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN' } });
  });

  it.each(endpoints)('$name returns 401 without a session', async ({ name }) => {
    expect((await call(name)).status).toBe(401);
  });

  it('rejects a session cookie edited to name another user', async () => {
    const forged = createSessionToken(advisor.id).replace(advisor.id, marketer.id);
    expect((await call('GET app/api/campaigns', { token: forged })).status).toBe(401);
  });

  it('rejects an expired session', () => {
    expect(readSessionToken(createSessionToken(marketer.id, 0))).toBeNull();
  });
});

describe('error responses', () => {
  it('recognises an AppError thrown by another copy of the module, as happens across Next.js bundles', async () => {
    vi.resetModules();
    const otherCopy = await import('@/lib/domain/errors');
    const response = await respond(() => Promise.reject(otherCopy.errors.notFound('Campaign')));
    expect(response.status).toBe(404);
  });
});

describe('planner API', () => {
  const token = createSessionToken(marketer.id);
  const json = async (response: Response) => (await response.json()) as CampaignView;

  it('runs the whole flow from brief to launch, enforcing each gate over HTTP', async () => {
    const created = await call('POST app/api/campaigns', { token, body: makeBrief() });
    expect(created.status).toBe(201);
    let campaign = await json(created);
    const params = { id: campaign.id };

    campaign = await json(await call('POST app/api/campaigns/[id]/approve-plan', { token, params, body: { version: campaign.version } }));

    const early = await call('POST app/api/campaigns/[id]/launch', { token, params, body: { confirm: true, version: campaign.version } });
    expect(early.status).toBe(422);

    const google = campaign.assets.find((a) => a.id === 'ad-google_search')!;
    const googleParams = { ...params, assetId: google.id };
    const tooLong = { ...google.content, fields: { ...(google.content as { fields: object }).fields, headline1: 'x'.repeat(31) } };
    await call('PATCH app/api/campaigns/[id]/assets/[assetId]', { token, params: googleParams, body: { revision: 1, content: tooLong } });
    const refused = await call('POST app/api/campaigns/[id]/assets/[assetId]/approve', { token, params: googleParams, body: { revision: 2 } });
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({ error: { code: 'CHECKS_FAILED', details: { issues: [{ path: 'headline1' }] } } });
    campaign = await json(await call('POST app/api/campaigns/[id]/assets/[assetId]/regenerate', { token, params: googleParams, body: { revision: 2 } }));

    for (const asset of campaign.assets) {
      const approved = await call('POST app/api/campaigns/[id]/assets/[assetId]/approve', { token, params: { ...params, assetId: asset.id }, body: { revision: asset.revision } });
      expect(approved.status).toBe(200);
      campaign = await json(approved);
    }

    const unconfirmed = await call('POST app/api/campaigns/[id]/launch', { token, params, body: { version: campaign.version } });
    expect(unconfirmed.status).toBe(400);
    const launched = await call('POST app/api/campaigns/[id]/launch', { token, params, body: { confirm: true, version: campaign.version } });
    expect(launched.status).toBe(200);
    expect((await json(launched)).launch?.items).toHaveLength(8);
  });

  it('reports which brief fields are invalid', async () => {
    const response = await call('POST app/api/campaigns', { token, body: { ...makeBrief(), paidBudget: -5, title: '' } });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { details: { fieldErrors: { paidBudget: expect.any(Array), title: expect.any(Array) } } } });
  });

  it('removes hidden control characters and broken Unicode, and keeps emoji and line breaks', async () => {
    const campaign = await json(
      await call('POST app/api/campaigns', { token, body: makeBrief({ title: 'Open\u0000 Day \ud800🎓', audience: 'Nurses\nand \u0007carers' }) }),
    );
    expect(campaign.brief).toMatchObject({ title: 'Open Day 🎓', audience: 'Nurses\nand carers' });
  });

  it('ignores attempts to set an estimate or a cost per registration directly', async () => {
    const campaign = await json(await call('POST app/api/campaigns', { token, body: makeBrief() }));
    const response = await call('PATCH app/api/campaigns/[id]/options/[optionId]', {
      token,
      params: { id: campaign.id, optionId: 'meta' },
      body: { budget: 100, estimatedRegistrations: 9999 },
    });
    expect(response.status).toBe(400);
  });

  it('chat only proposes: nothing is created until the user confirms', async () => {
    const count = async () => ((await (await call('GET app/api/campaigns', { token })).json()) as unknown[]).length;
    const before = await count();
    const reply = await call('POST app/api/chat', { token, body: { message: 'Plan a webinar for the Online MBA on Jan 14 with $4,000' } });
    expect(await reply.json()).toMatchObject({ proposals: [{ action: { type: 'create_campaign' } }] });
    expect(await count()).toBe(before);
  });
});
