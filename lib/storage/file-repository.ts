import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { AuditEntry, Campaign } from '@/lib/domain/types';
import { AUDIT_PAGE_SIZE, VersionConflictError, type CampaignRepository } from './types';

interface Database {
  campaigns: Record<string, Campaign>;
  audit: AuditEntry[];
}

/** Keeps everything in one JSON file. For local use by a single server process. */
export class FileRepository implements CampaignRepository {
  /** Operations run one at a time, so a read never overlaps a write. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly path: string) {}

  list() {
    return this.exclusive(async () => {
      const { campaigns } = await this.read();
      return Object.values(campaigns).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }

  get(id: string) {
    return this.exclusive(async () => (await this.read()).campaigns[id] ?? null);
  }

  save(campaign: Campaign, audit: AuditEntry[]) {
    return this.exclusive(async () => {
      const db = await this.read();
      const storedVersion = db.campaigns[campaign.id]?.version ?? 0;
      if (storedVersion !== campaign.version - 1) throw new VersionConflictError(campaign.id);
      db.campaigns[campaign.id] = campaign;
      db.audit.push(...audit);
      await this.write(db);
    });
  }

  listAudit({ campaignId }: { campaignId?: string } = {}) {
    return this.exclusive(async () => {
      const { audit } = await this.read();
      const matching = campaignId ? audit.filter((entry) => entry.campaignId === campaignId) : audit;
      return matching.slice(-AUDIT_PAGE_SIZE).reverse();
    });
  }

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async read(): Promise<Database> {
    try {
      return JSON.parse(await readFile(this.path, 'utf8')) as Database;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { campaigns: {}, audit: [] };
      throw error;
    }
  }

  /** Writes a temporary file and renames it, so a crash cannot leave half a database. */
  private async write(db: Database): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.tmp`;
    await writeFile(temporary, JSON.stringify(db, null, 2));
    await rename(temporary, this.path);
  }
}
