import { runChecks } from '@/lib/checks';
import { launchBlockers, planBlockers, summarizePlan, toCampaignView, type CampaignView } from '@/lib/domain/campaign';
import { CHANNELS } from '@/lib/domain/channels';
import { isInPast } from '@/lib/domain/dates';
import { errors } from '@/lib/domain/errors';
import { estimateRegistrations, recommendOptions } from '@/lib/domain/recommend';
import type { AssetContent, Brief, OptionPatch } from '@/lib/domain/schemas';
import type { Asset, AuditAction, AuditEntry, Campaign, ChannelOption, User } from '@/lib/domain/types';
import type { CampaignGenerator } from '@/lib/generators';
import type { DraftTarget } from '@/lib/generators/types';
import { VersionConflictError, type CampaignRepository } from '@/lib/storage';
import { buildLaunchRecord } from './launch';

export interface ServiceDeps {
  repository: CampaignRepository;
  generator: CampaignGenerator;
  now: () => Date;
  newId: () => string;
}

/** What a change produces: the new campaign and how to describe it in the audit log. */
interface Change {
  campaign: Campaign;
  action: AuditAction;
  target: AuditEntry['target'];
  metadata: Record<string, unknown>;
}

const MAX_SAVE_ATTEMPTS = 4;

/**
 * The campaign workflow. Every gate and every audit entry is here, so an API route,
 * the chat panel or a script all get the same enforcement.
 */
export class CampaignService {
  constructor(private readonly deps: ServiceDeps) {}

  async list(): Promise<CampaignView[]> {
    return (await this.deps.repository.list()).map((campaign) => this.view(campaign));
  }

  async get(id: string): Promise<CampaignView> {
    return this.view(await this.load(id));
  }

  async listAudit(filter?: { campaignId?: string }): Promise<AuditEntry[]> {
    return this.deps.repository.listAudit(filter);
  }

  // Step 1: brief

  async create(actor: User, brief: Brief): Promise<CampaignView> {
    this.requireFutureDate(brief);
    const at = this.deps.now().toISOString();
    const id = this.deps.newId();
    const campaign: Campaign = {
      id,
      version: 0,
      status: 'planning',
      brief,
      options: recommendOptions(brief),
      assets: [],
      createdBy: actor.email,
      createdAt: at,
      updatedAt: at,
    };
    return this.save(actor, {
      campaign,
      action: 'campaign.created',
      target: { type: 'campaign', id, label: brief.title },
      metadata: { paidBudget: brief.paidBudget, registrationGoal: brief.registrationGoal },
    });
  }

  /** Changing the brief changes what we would recommend, so the options are generated again. */
  async updateBrief(actor: User, id: string, brief: Brief): Promise<CampaignView> {
    this.requireFutureDate(brief);
    return this.change(actor, id, (campaign) => {
      requirePlanning(campaign);
      const changed = (Object.keys(brief) as (keyof Brief)[]).filter((key) => brief[key] !== campaign.brief[key]);
      return {
        campaign: { ...campaign, brief, options: recommendOptions(brief) },
        action: 'brief.edited',
        target: { type: 'brief', id, label: brief.title },
        metadata: { changes: diff(campaign.brief, brief, changed) },
      };
    });
  }

  // Step 2: recommendations

  async updateOption(actor: User, id: string, optionId: string, patch: OptionPatch): Promise<CampaignView> {
    return this.change(actor, id, (campaign) => {
      requirePlanning(campaign);
      const option = campaign.options.find((o) => o.id === optionId);
      if (!option) throw errors.notFound('Channel option');
      const budget = patch.budget ?? option.budget;
      const updated: ChannelOption = {
        ...option,
        budget,
        selected: patch.selected ?? option.selected,
        estimatedRegistrations: estimateRegistrations(budget, option.costPerRegistration),
      };
      const changed = (['budget', 'selected'] as const).filter((key) => updated[key] !== option[key]);
      return {
        campaign: { ...campaign, options: campaign.options.map((o) => (o.id === optionId ? updated : o)) },
        action: 'option.edited',
        target: { type: 'option', id: optionId, label: CHANNELS[option.channel].name },
        metadata: { changes: diff(option, updated, changed) },
      };
    });
  }

  /** `version` is the plan the user reviewed. If it has changed since, they must look again. */
  async approvePlan(actor: User, id: string, version: number): Promise<CampaignView> {
    const campaign = await this.load(id);
    requirePlanning(campaign);
    if (campaign.version !== version) throw errors.stale();
    const blockers = planBlockers(campaign);
    if (blockers.length > 0) throw errors.blocked('PLAN_BLOCKED', blockers.join(' '), { blockers });

    const channels = campaign.options.filter((o) => o.selected).map((o) => o.channel);
    const targets: DraftTarget[] = [
      ...channels.map((channel) => ({ kind: 'ad', channel }) as const),
      { kind: 'landing_page' },
      { kind: 'registration_form' },
    ];
    const assets = await Promise.all(targets.map((target) => this.draftAsset(campaign.brief, target)));

    return this.save(actor, {
      campaign: { ...campaign, status: 'drafting', assets },
      action: 'plan.approved',
      target: { type: 'plan', id, label: 'Campaign plan' },
      metadata: { channels, ...summarizePlan(campaign) },
    });
  }

  // Step 3: drafts

  /** Any edit returns the asset to draft, because the approval was for the earlier wording. */
  async editAsset(actor: User, id: string, assetId: string, revision: number, content: AssetContent): Promise<CampaignView> {
    return this.change(actor, id, (campaign) => {
      const asset = requireAsset(campaign, assetId, revision);
      if (!isSameKind(asset.content, content)) throw errors.invalid('An edit cannot change what kind of asset this is.');
      return {
        campaign: replaceAsset(campaign, { ...toDraft(asset), content, revision: asset.revision + 1 }),
        action: 'asset.edited',
        target: { type: 'asset', id: assetId, label: asset.name },
        metadata: { revision: asset.revision + 1, wasApproved: asset.status === 'approved', before: asset.content, after: content },
      };
    });
  }

  async regenerateAsset(actor: User, id: string, assetId: string, revision: number): Promise<CampaignView> {
    const before = await this.load(id);
    const current = requireAsset(before, assetId, revision);
    const variant = current.variant + 1;
    // Drafting can take seconds, so it happens before the save and is not repeated on a retry.
    const draft = await this.deps.generator.generate({ brief: before.brief, target: targetOf(current.content), variant });

    return this.change(actor, id, (campaign) => {
      const asset = requireAsset(campaign, assetId, revision);
      const next: Asset = {
        ...toDraft(asset),
        content: draft.content,
        generatedBy: draft.generatedBy,
        generationNote: draft.note,
        revision: asset.revision + 1,
        variant,
      };
      return {
        campaign: replaceAsset(campaign, next),
        action: 'asset.regenerated',
        target: { type: 'asset', id: assetId, label: asset.name },
        metadata: { revision: next.revision, wasApproved: asset.status === 'approved', generatedBy: draft.generatedBy },
      };
    });
  }

  // Step 4: checks gate the approval

  async approveAsset(actor: User, id: string, assetId: string, revision: number): Promise<CampaignView> {
    return this.change(actor, id, (campaign) => {
      const asset = requireAsset(campaign, assetId, revision);
      if (asset.status === 'approved') throw errors.wrongStage(`${asset.name} is already approved.`);
      const issues = runChecks(asset.content);
      if (issues.length > 0) {
        throw errors.blocked('CHECKS_FAILED', `${asset.name} cannot be approved: ${issues.map((i) => i.message).join(' ')}`, { issues });
      }
      return {
        campaign: replaceAsset(campaign, { ...asset, status: 'approved', approvedBy: actor.email, approvedAt: this.deps.now().toISOString() }),
        action: 'asset.approved',
        target: { type: 'asset', id: assetId, label: asset.name },
        metadata: { revision },
      };
    });
  }

  // Step 5: launch

  async launch(actor: User, id: string, version: number): Promise<CampaignView> {
    const campaign = await this.load(id);
    if (campaign.status === 'launched') throw errors.wrongStage('This campaign is already live.');
    if (campaign.status === 'planning') throw errors.wrongStage('Approve the plan and its drafts before launching.');
    const blockers = launchBlockers(campaign, this.deps.now());
    if (blockers.length > 0) throw errors.blocked('LAUNCH_BLOCKED', blockers.join(' '), { blockers });
    if (campaign.version !== version) throw errors.stale();

    const launch = buildLaunchRecord(campaign, actor, this.deps.now());
    return this.save(actor, {
      campaign: { ...campaign, status: 'launched', launch },
      action: 'campaign.launched',
      target: { type: 'campaign', id, label: campaign.brief.title },
      metadata: {
        totalBudget: launch.totalBudget,
        estimatedRegistrations: launch.estimatedRegistrations,
        live: launch.items.map((item) => item.name),
      },
    });
  }

  // Internals

  private view(campaign: Campaign): CampaignView {
    return toCampaignView(campaign, this.deps.now());
  }

  private async load(id: string): Promise<Campaign> {
    const campaign = await this.deps.repository.get(id);
    if (!campaign) throw errors.notFound('Campaign');
    return campaign;
  }

  private requireFutureDate(brief: Brief): void {
    if (isInPast(brief, this.deps.now())) {
      throw errors.invalid('The event date must be in the future.', { fieldErrors: { startsAt: ['Choose a future date and time'] } });
    }
  }

  private async draftAsset(brief: Brief, target: DraftTarget): Promise<Asset> {
    const draft = await this.deps.generator.generate({ brief, target, variant: 0 });
    return {
      id: target.kind === 'ad' ? `ad-${target.channel}` : target.kind,
      name: target.kind === 'ad' ? `${CHANNELS[target.channel].name} ad` : target.kind === 'landing_page' ? 'Landing page' : 'Registration form',
      content: draft.content,
      generatedBy: draft.generatedBy,
      generationNote: draft.note,
      status: 'draft',
      revision: 1,
      variant: 0,
    };
  }

  /**
   * Loads, applies `apply`, and saves. If another save got in between, it starts over
   * from the fresh campaign, so every gate inside `apply` is evaluated again.
   */
  private async change(actor: User, id: string, apply: (campaign: Campaign) => Change): Promise<CampaignView> {
    for (let attempt = 1; ; attempt++) {
      const change = apply(await this.load(id));
      try {
        return await this.saveOnce(actor, change);
      } catch (error) {
        if (!(error instanceof VersionConflictError)) throw error;
        if (attempt === MAX_SAVE_ATTEMPTS) throw errors.stale();
      }
    }
  }

  /** For actions tied to the exact version the user reviewed: a conflict is reported, not retried. */
  private async save(actor: User, change: Change): Promise<CampaignView> {
    try {
      return await this.saveOnce(actor, change);
    } catch (error) {
      throw error instanceof VersionConflictError ? errors.stale() : error;
    }
  }

  private async saveOnce(actor: User, { campaign, action, target, metadata }: Change): Promise<CampaignView> {
    const at = this.deps.now().toISOString();
    const next: Campaign = { ...campaign, version: campaign.version + 1, updatedAt: at };
    const entry: AuditEntry = {
      id: this.deps.newId(),
      at,
      actor: { id: actor.id, name: actor.name, email: actor.email, role: actor.role },
      action,
      campaignId: campaign.id,
      campaignTitle: campaign.brief.title,
      target,
      metadata,
    };
    await this.deps.repository.save(next, [entry]);
    return this.view(next);
  }
}

function requirePlanning(campaign: Campaign): void {
  if (campaign.status !== 'planning') throw errors.wrongStage('The plan is approved and can no longer be changed.');
}

/** Finds an asset that may still change, and checks it is the revision the user was looking at. */
function requireAsset(campaign: Campaign, assetId: string, revision: number): Asset {
  if (campaign.status === 'launched') throw errors.wrongStage('This campaign is live, so its assets are locked.');
  const asset = campaign.assets.find((a) => a.id === assetId);
  if (!asset) throw errors.notFound('Asset');
  if (asset.revision !== revision) throw errors.stale();
  return asset;
}

function replaceAsset(campaign: Campaign, asset: Asset): Campaign {
  return { ...campaign, assets: campaign.assets.map((a) => (a.id === asset.id ? asset : a)) };
}

function toDraft(asset: Asset): Asset {
  return { ...asset, status: 'draft', approvedBy: undefined, approvedAt: undefined };
}

function targetOf(content: AssetContent): DraftTarget {
  return content.kind === 'ad' ? { kind: 'ad', channel: content.channel } : { kind: content.kind };
}

function isSameKind(a: AssetContent, b: AssetContent): boolean {
  return a.kind === b.kind && (a.kind !== 'ad' || b.kind !== 'ad' || a.channel === b.channel);
}

function diff<T extends object>(before: T, after: T, keys: (keyof T)[]) {
  return Object.fromEntries(keys.map((key) => [key, { from: before[key], to: after[key] }]));
}
