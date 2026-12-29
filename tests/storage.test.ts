import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuditEntry, Campaign } from '@/lib/domain/types';
import { createRepository, VersionConflictError, type CampaignRepository } from '@/lib/storage';
import { FileRepository } from '@/lib/storage/file-repository';
import { PostgresRepository } from '@/lib/storage/postgres-repository';
import { briefSchema } from '@/lib/domain/schemas';
import { makeBrief, tempDataFile } from './helpers';

const campaign = (id: string, version: number): Campaign => ({
  id,
  version,
  status: 'planning',
  brief: makeBrief(),
  options: [],
  assets: [],
  createdBy: 'maya.chen@example.edu',
  createdAt: '2026-12-29T15:00:00.000Z',
  updatedAt: `2026-12-29T15:00:0${version}.000Z`,
});
const entry = (id: string, campaignId: string): AuditEntry => ({
  id,
  at: '2026-12-29T15:00:00.000Z',
  actor: { id: 'maya', name: 'Maya Chen', email: 'maya.chen@example.edu', role: 'marketing' },
  action: 'brief.edited',
  campaignId,
  campaignTitle: 'Test',
  target: { type: 'brief', id: campaignId, label: 'Test' },
  metadata: {},
});

/**
 * PGlite is real Postgres compiled to WebAssembly, so this runs the production SQL.
 * It is slow to start, so all tests share one instance and each begins with no tables.
 */
let db: PGlite;
beforeAll(async () => {
  db = await PGlite.create();
}, 60_000);
afterAll(() => db.close());

const adapters: Record<string, () => CampaignRepository | Promise<CampaignRepository>> = {
  FileRepository: () => new FileRepository(tempDataFile()),
  PostgresRepository: async () => {
    await db.exec('DROP TABLE IF EXISTS campaigns, audit_log');
    return new PostgresRepository(async (sql, params) => (await db.query<Record<string, unknown>>(sql, params)).rows);
  },
};

describe.each(Object.entries(adapters))('%s', (_name, create) => {
  it('stores awkward text once the brief schema has cleaned it', async () => {
    const repository = await create();
    const brief = briefSchema.parse(makeBrief({ title: `It's\u0000 "great" \ud800🎓'; DROP TABLE campaigns;--` }));
    await repository.save({ ...campaign('a', 1), brief }, [entry('1', 'a')]);
    expect((await repository.get('a'))?.brief.title).toBe(`It's "great" 🎓'; DROP TABLE campaigns;--`);
  });

  it('saves and returns campaigns, most recently updated first', async () => {
    const repo = await create();
    await repo.save(campaign('a', 1), []);
    await repo.save(campaign('b', 1), []);
    await repo.save(campaign('a', 2), []);
    expect(await repo.get('a')).toEqual(campaign('a', 2));
    expect(await repo.get('missing')).toBeNull();
    expect((await repo.list()).map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('rejects a save from an old version, and does not log it', async () => {
    const repo = await create();
    await repo.save(campaign('a', 1), [entry('1', 'a')]);
    await repo.save(campaign('a', 2), [entry('2', 'a')]);
    for (const stale of [campaign('a', 1), campaign('a', 2), campaign('a', 4), campaign('new', 2)]) {
      await expect(repo.save(stale, [entry('x', stale.id)])).rejects.toBeInstanceOf(VersionConflictError);
    }
    expect((await repo.listAudit()).map((e) => e.id)).toEqual(['2', '1']);
  });

  it('filters the audit log by campaign and keeps the order within one save', async () => {
    const repo = await create();
    await repo.save(campaign('a', 1), [entry('1', 'a'), entry('2', 'a')]);
    await repo.save(campaign('b', 1), [entry('3', 'b')]);
    expect((await repo.listAudit()).map((e) => e.id)).toEqual(['3', '2', '1']);
    expect((await repo.listAudit({ campaignId: 'a' })).map((e) => e.id)).toEqual(['2', '1']);
  });
});

describe('persistence', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('survives a restart: a new repository on the same file sees the data', async () => {
    const path = tempDataFile();
    await new FileRepository(path).save(campaign('a', 1), [entry('1', 'a')]);
    const reopened = new FileRepository(path);
    expect(await reopened.get('a')).toEqual(campaign('a', 1));
    expect(await reopened.listAudit()).toHaveLength(1);
  });

  it('refuses to use the file store on Vercel, where it would lose data', () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('DATABASE_URL', '');
    expect(() => createRepository()).toThrow(/DATABASE_URL/);
  });
});
