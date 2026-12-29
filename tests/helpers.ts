import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { USERS } from '@/lib/auth/users';
import type { Brief } from '@/lib/domain/schemas';
import { TemplateGenerator } from '@/lib/generators/template-generator';
import { CampaignService, type ServiceDeps } from '@/lib/services/campaign-service';
import { FileRepository } from '@/lib/storage/file-repository';

export const NOW = new Date('2026-12-29T15:00:00Z');
export const marketer = USERS.find((u) => u.role === 'marketing')!;
export const advisor = USERS.find((u) => u.role === 'admissions_advisor')!;

export function makeBrief(overrides: Partial<Brief> = {}): Brief {
  return {
    eventType: 'webinar',
    program: 'online-mba',
    title: 'Inside the Online MBA',
    startsAt: '2099-01-14T18:00',
    timezone: 'America/New_York',
    audience: 'Working professionals with three or more years of experience',
    registrationGoal: 100,
    paidBudget: 4000,
    ...overrides,
  };
}

export function tempDataFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'edmo-test-')), 'db.json');
}

export function makeService(overrides: Partial<ServiceDeps> = {}) {
  let id = 0;
  return new CampaignService({
    repository: new FileRepository(tempDataFile()),
    generator: new TemplateGenerator(),
    now: () => NOW,
    newId: () => `id${++id}`,
    ...overrides,
  });
}

/** A campaign whose plan is approved and whose drafts are waiting for review. */
export async function makeDraftingCampaign(service: CampaignService) {
  const { id, version } = await service.create(marketer, makeBrief());
  return service.approvePlan(marketer, id, version);
}

export async function approveAll(service: CampaignService, id: string) {
  let campaign = await service.get(id);
  for (const asset of campaign.assets.filter((a) => a.status === 'draft')) {
    campaign = await service.approveAsset(marketer, id, asset.id, asset.revision);
  }
  return campaign;
}
