import type { AuditEntry, Campaign } from '@/lib/domain/types';

/**
 * Persistence for the planner. Both adapters pass the same contract tests.
 *
 * There is one write method on purpose: a change and its audit entries are saved
 * together or not at all, so there can be no unlogged change. Audit entries
 * can be added and read but never updated or deleted.
 */
export interface CampaignRepository {
  list(): Promise<Campaign[]>;
  get(id: string): Promise<Campaign | null>;
  /**
   * Saves `campaign` if the stored version is still `campaign.version - 1` (0 when new).
   * Throws VersionConflictError if someone else saved first.
   */
  save(campaign: Campaign, audit: AuditEntry[]): Promise<void>;
  /** Newest first. */
  listAudit(filter?: { campaignId?: string }): Promise<AuditEntry[]>;
}

export const AUDIT_PAGE_SIZE = 500;

export class VersionConflictError extends Error {
  constructor(id: string) {
    super(`Campaign ${id} was changed by someone else`);
    this.name = 'VersionConflictError';
  }
}
