import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';
import { errors } from '@/lib/domain/errors';
import { FileRepository } from './file-repository';
import { PostgresRepository } from './postgres-repository';
import type { CampaignRepository } from './types';

export { VersionConflictError, type CampaignRepository } from './types';

/** Postgres when DATABASE_URL is set, otherwise a local JSON file. */
export function createRepository(): CampaignRepository {
  if (process.env.DATABASE_URL) {
    const sql = neon(process.env.DATABASE_URL);
    return new PostgresRepository((text, params) => sql.query(text, params));
  }
  if (process.env.VERCEL) {
    // Vercel's disk is read-only and not shared, so a file store would silently lose data.
    throw errors.misconfigured('DATABASE_URL is not set. Connect a Postgres database to this Vercel project, then redeploy.');
  }
  return new FileRepository(process.env.DATA_FILE || join(process.cwd(), 'data', 'db.json'));
}
