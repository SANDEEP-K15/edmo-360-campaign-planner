import type { AuditEntry, Campaign } from '@/lib/domain/types';
import { AUDIT_PAGE_SIZE, VersionConflictError, type CampaignRepository } from './types';

/** The one thing needed from a driver. Neon provides it in production, PGlite in tests. */
export type Query = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS campaigns (
     id text PRIMARY KEY,
     version integer NOT NULL,
     data jsonb NOT NULL,
     updated_at timestamptz NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS audit_log (
     seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     campaign_id text NOT NULL,
     entry jsonb NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS audit_log_campaign ON audit_log (campaign_id, seq DESC)`,
];

/**
 * A single statement, so it is atomic without a transaction (the Neon HTTP driver has no sessions).
 * The upsert applies only when the version matches, and the log is written only if the upsert applied.
 */
const SAVE = `
  WITH saved AS (
    INSERT INTO campaigns (id, version, data, updated_at)
    SELECT $1::text, $2::int, $3::jsonb, $4::timestamptz
    WHERE $2::int = 1 OR EXISTS (SELECT 1 FROM campaigns WHERE id = $1::text)
    ON CONFLICT (id) DO UPDATE
      SET version = EXCLUDED.version, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at
      WHERE campaigns.version = EXCLUDED.version - 1
    RETURNING id
  ), logged AS (
    INSERT INTO audit_log (campaign_id, entry)
    SELECT saved.id, item.entry
    FROM saved, jsonb_array_elements($5::jsonb) WITH ORDINALITY AS item(entry, position)
    ORDER BY item.position
  )
  SELECT id FROM saved`;

export class PostgresRepository implements CampaignRepository {
  private ready: Promise<void> | null = null;

  constructor(private readonly rawQuery: Query) {}

  async list(): Promise<Campaign[]> {
    const rows = await this.query('SELECT data FROM campaigns ORDER BY updated_at DESC');
    return rows.map((row) => row.data as Campaign);
  }

  async get(id: string): Promise<Campaign | null> {
    const rows = await this.query('SELECT data FROM campaigns WHERE id = $1', [id]);
    return (rows[0]?.data as Campaign | undefined) ?? null;
  }

  async save(campaign: Campaign, audit: AuditEntry[]): Promise<void> {
    const rows = await this.query(SAVE, [campaign.id, campaign.version, JSON.stringify(campaign), campaign.updatedAt, JSON.stringify(audit)]);
    if (rows.length === 0) throw new VersionConflictError(campaign.id);
  }

  async listAudit({ campaignId }: { campaignId?: string } = {}): Promise<AuditEntry[]> {
    const rows = await this.query(
      `SELECT entry FROM audit_log WHERE $1::text IS NULL OR campaign_id = $1::text ORDER BY seq DESC LIMIT ${AUDIT_PAGE_SIZE}`,
      [campaignId ?? null],
    );
    return rows.map((row) => row.entry as AuditEntry);
  }

  private async query(sql: string, params: unknown[] = []) {
    this.ready ??= this.createTables();
    await this.ready;
    return this.rawQuery(sql, params);
  }

  private async createTables(): Promise<void> {
    try {
      for (const statement of SCHEMA) await this.rawQuery(statement);
    } catch (error) {
      this.ready = null; // Try again on the next request.
      throw error;
    }
  }
}
