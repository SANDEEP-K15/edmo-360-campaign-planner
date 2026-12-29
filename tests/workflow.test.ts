import { beforeEach, describe, expect, it } from 'vitest';
import type { CampaignService } from '@/lib/services/campaign-service';
import { TemplateGenerator } from '@/lib/generators/template-generator';
import { FileRepository } from '@/lib/storage/file-repository';
import { approveAll, makeBrief, makeDraftingCampaign, makeService, marketer, NOW, tempDataFile } from './helpers';

let service: CampaignService;
beforeEach(() => {
  service = makeService();
});

describe('plan', () => {
  it('recalculates estimated registrations on the server when a budget changes', async () => {
    const { id } = await service.create(marketer, makeBrief());
    const campaign = await service.updateOption(marketer, id, 'linkedin', { budget: 1000 });
    expect(campaign.options.find((o) => o.id === 'linkedin')).toMatchObject({ budget: 1000, estimatedRegistrations: 15 }); // 1000 / 64
    expect(campaign.summary.totalBudget).toBe(campaign.options.reduce((sum, o) => sum + o.budget, 0));
  });

  it('leaves deselected channels out of the totals', async () => {
    const created = await service.create(marketer, makeBrief());
    const linkedin = created.options.find((o) => o.id === 'linkedin')!;
    const { summary } = await service.updateOption(marketer, created.id, 'linkedin', { selected: false });
    expect(summary.totalBudget).toBe(4000 - linkedin.budget);
    expect(summary.estimatedRegistrations).toBe(created.summary.estimatedRegistrations - linkedin.estimatedRegistrations);
  });

  it('blocks approval with no channels, or over budget', async () => {
    const created = await service.create(marketer, makeBrief());
    let campaign = await service.updateOption(marketer, created.id, 'meta', { budget: 9000 });
    await expect(service.approvePlan(marketer, created.id, campaign.version)).rejects.toMatchObject({ status: 422, code: 'PLAN_BLOCKED' });

    for (const option of created.options) campaign = await service.updateOption(marketer, created.id, option.id, { selected: false });
    await expect(service.approvePlan(marketer, created.id, campaign.version)).rejects.toMatchObject({ code: 'PLAN_BLOCKED' });
  });

  it('refuses to approve a plan that changed after the user reviewed it', async () => {
    const { id, version } = await service.create(marketer, makeBrief());
    await service.updateOption(marketer, id, 'meta', { budget: 10 });
    await expect(service.approvePlan(marketer, id, version)).rejects.toMatchObject({ status: 409, code: 'STALE' });
  });

  it('drafts one ad per selected channel, one landing page and one form', async () => {
    const { id } = await service.create(marketer, makeBrief());
    const { version } = await service.updateOption(marketer, id, 'meta', { selected: false });
    const { assets } = await service.approvePlan(marketer, id, version);
    expect(assets.map((a) => a.id).sort()).toEqual(['ad-email', 'ad-google_search', 'ad-linkedin', 'ad-organic_social', 'ad-retargeting', 'landing_page', 'registration_form']);
    await expect(service.updateOption(marketer, id, 'meta', { selected: true })).rejects.toMatchObject({ code: 'WRONG_STAGE' });
  });

  it('rejects an event in the past', async () => {
    await expect(service.create(marketer, makeBrief({ startsAt: '2026-12-29T09:59' }))).rejects.toMatchObject({ status: 400 });
  });
});

describe('asset approval', () => {
  it('approves an asset that passes the checks', async () => {
    const { id } = await makeDraftingCampaign(service);
    const campaign = await service.approveAsset(marketer, id, 'ad-google_search', 1);
    expect(campaign.assets.find((a) => a.id === 'ad-google_search')).toMatchObject({ status: 'approved', approvedBy: marketer.email });
  });

  it('saves a non-compliant edit as a draft but refuses to approve it', async () => {
    const { id, assets } = await makeDraftingCampaign(service);
    const { content } = assets.find((a) => a.id === 'ad-google_search')!;
    if (content.kind !== 'ad') throw new Error('expected an ad');
    const edited = { ...content, fields: { ...content.fields, headline1: 'Guaranteed Admission to Our MBA Program' } };
    await service.editAsset(marketer, id, 'ad-google_search', 1, edited);

    await expect(service.approveAsset(marketer, id, 'ad-google_search', 2)).rejects.toMatchObject({
      status: 422,
      code: 'CHECKS_FAILED',
      details: { issues: [{ code: 'TOO_LONG' }, { code: 'PROHIBITED_CLAIM' }] },
    });
    expect((await service.get(id)).assets.find((a) => a.id === 'ad-google_search')?.status).toBe('draft');
  });

  it('refuses to approve a form after its consent field is removed', async () => {
    const { id, assets } = await makeDraftingCampaign(service);
    const { content } = assets.find((a) => a.id === 'registration_form')!;
    if (content.kind !== 'registration_form') throw new Error('expected a form');
    await service.editAsset(marketer, id, 'registration_form', 1, { ...content, fields: content.fields.filter((f) => f.type !== 'email_consent') });
    await expect(service.approveAsset(marketer, id, 'registration_form', 2)).rejects.toMatchObject({ code: 'CHECKS_FAILED' });
  });

  it('withdraws approval when an approved asset is edited or regenerated', async () => {
    const { id, assets } = await makeDraftingCampaign(service);
    await approveAll(service, id);
    const page = assets.find((a) => a.id === 'landing_page')!;
    const edited = await service.editAsset(marketer, id, page.id, 1, page.content);
    expect(edited.assets.find((a) => a.id === page.id)?.status).toBe('draft');
    const regenerated = await service.regenerateAsset(marketer, id, 'ad-meta', 1);
    expect(regenerated.assets.find((a) => a.id === 'ad-meta')).toMatchObject({ status: 'draft', revision: 2 });
  });

  it('regenerates different wording', async () => {
    const { id, assets } = await makeDraftingCampaign(service);
    const after = await service.regenerateAsset(marketer, id, 'ad-meta', 1);
    expect(after.assets.find((a) => a.id === 'ad-meta')?.content).not.toEqual(assets.find((a) => a.id === 'ad-meta')?.content);
  });

  it('refuses to approve wording the user has not seen', async () => {
    const { id } = await makeDraftingCampaign(service);
    await service.regenerateAsset(marketer, id, 'ad-meta', 1);
    await expect(service.approveAsset(marketer, id, 'ad-meta', 1)).rejects.toMatchObject({ status: 409, code: 'STALE' });
  });

  it('keeps both approvals when two arrive at the same time', async () => {
    const { id } = await makeDraftingCampaign(service);
    await Promise.all([service.approveAsset(marketer, id, 'ad-meta', 1), service.approveAsset(marketer, id, 'landing_page', 1)]);
    const { assets } = await service.get(id);
    expect(assets.filter((a) => a.status === 'approved').map((a) => a.id).sort()).toEqual(['ad-meta', 'landing_page']);
  });
});

describe('launch', () => {
  it('is blocked while any asset is unapproved, and names it', async () => {
    const { id } = await makeDraftingCampaign(service);
    await approveAll(service, id);
    const { version } = await service.regenerateAsset(marketer, id, 'ad-email', 1);
    await expect(service.launch(marketer, id, version)).rejects.toMatchObject({
      status: 422,
      code: 'LAUNCH_BLOCKED',
      details: { blockers: ['Email ad is not approved.'] },
    });
  });

  it('is blocked before the plan is approved', async () => {
    const { id, version } = await service.create(marketer, makeBrief());
    await expect(service.launch(marketer, id, version)).rejects.toMatchObject({ code: 'WRONG_STAGE' });
  });

  it('goes live once everything is approved, lists every asset, then locks', async () => {
    const { id } = await makeDraftingCampaign(service);
    const { version } = await approveAll(service, id);
    const live = await service.launch(marketer, id, version);
    expect(live.status).toBe('launched');
    expect(live.launch?.items.map((i) => i.assetId)).toEqual(live.assets.map((a) => a.id));
    expect(live.launch?.totalBudget).toBe(4000);

    await expect(service.launch(marketer, id, live.version)).rejects.toMatchObject({ code: 'WRONG_STAGE' });
    await expect(service.regenerateAsset(marketer, id, 'ad-meta', 1)).rejects.toMatchObject({ code: 'WRONG_STAGE' });
  });

  it('is blocked once the event date has passed', async () => {
    const repository = new FileRepository(tempDataFile());
    const before = makeService({ repository });
    const { id } = await makeDraftingCampaign(before);
    const { version } = await approveAll(before, id);
    const later = makeService({ repository, generator: new TemplateGenerator(), now: () => new Date('2099-02-01T00:00:00Z') });
    await expect(later.launch(marketer, id, version)).rejects.toMatchObject({ code: 'LAUNCH_BLOCKED' });
  });
});

describe('audit log', () => {
  it('records who did what and when, for edits, approvals and the launch', async () => {
    const { id, assets } = await makeDraftingCampaign(service);
    await service.editAsset(marketer, id, 'landing_page', 1, assets.find((a) => a.id === 'landing_page')!.content);
    const { version } = await approveAll(service, id);
    await service.launch(marketer, id, version);

    const log = await service.listAudit({ campaignId: id });
    expect(log.map((e) => e.action).reverse()).toEqual([
      'campaign.created',
      'plan.approved',
      'asset.edited',
      ...assets.map(() => 'asset.approved'),
      'campaign.launched',
    ]);
    for (const entry of log) {
      expect(entry).toMatchObject({ at: NOW.toISOString(), campaignId: id, actor: { email: marketer.email, role: 'marketing' } });
      expect(entry.target.label).toBeTruthy();
    }
  });

  it('records the old and new value of a budget edit', async () => {
    const { id, options } = await service.create(marketer, makeBrief());
    const before = options.find((o) => o.id === 'email')!.budget;
    await service.updateOption(marketer, id, 'email', { budget: 50 });
    expect((await service.listAudit())[0]).toMatchObject({ action: 'option.edited', metadata: { changes: { budget: { from: before, to: 50 } } } });
  });

  it('does not record an approval that was refused', async () => {
    const { id } = await service.create(marketer, makeBrief());
    await service.approvePlan(marketer, id, 99).catch(() => undefined);
    expect((await service.listAudit()).map((e) => e.action)).toEqual(['campaign.created']);
  });
});
