import { randomBytes } from 'node:crypto';
import { createGenerator } from '@/lib/generators';
import { createRepository } from '@/lib/storage';
import { CampaignService } from './campaign-service';

/** Kept on globalThis so all route bundles share one repository, and with it one write queue. */
const shared = globalThis as typeof globalThis & { campaignService?: CampaignService };

export function getCampaignService(): CampaignService {
  shared.campaignService ??= new CampaignService({
    repository: createRepository(),
    generator: createGenerator(),
    now: () => new Date(),
    newId: () => randomBytes(5).toString('hex'),
  });
  return shared.campaignService;
}
