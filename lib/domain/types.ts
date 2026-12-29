import type { ChannelId } from './channels';
import type { AssetContent, Brief } from './schemas';

export type Role = 'marketing' | 'admissions_advisor';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface ChannelOption {
  id: string;
  channel: ChannelId;
  audience: string;
  rationale: string;
  budget: number;
  /** Snapshot of the channel's CPR when this option was generated. */
  costPerRegistration: number;
  /** Always budget / costPerRegistration, rounded down. Computed on the server. */
  estimatedRegistrations: number;
  selected: boolean;
}

export type GeneratorName = 'template' | 'llm';

export interface Asset {
  id: string;
  name: string;
  content: AssetContent;
  status: 'draft' | 'approved';
  /** Goes up whenever the content changes. An approval must name the revision it reviewed. */
  revision: number;
  /** Which alternative wording to ask the generator for. Goes up on each regenerate. */
  variant: number;
  generatedBy: GeneratorName;
  /** Set when the LLM could not be used and the template stepped in. */
  generationNote?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface LiveItem {
  assetId: string;
  name: string;
  kind: AssetContent['kind'];
  channel?: ChannelId;
  /** Simulated identifier; nothing is sent to a real ad platform. */
  reference: string;
  budget?: number;
  estimatedRegistrations?: number;
  url?: string;
}

export interface LaunchRecord {
  launchedAt: string;
  launchedBy: string;
  totalBudget: number;
  estimatedRegistrations: number;
  items: LiveItem[];
}

/** planning → drafting (plan approved) → launched. There is no way back. */
export type CampaignStatus = 'planning' | 'drafting' | 'launched';

export interface Campaign {
  id: string;
  /** Goes up on every save. Storage rejects a save made from an older version. */
  version: number;
  status: CampaignStatus;
  brief: Brief;
  options: ChannelOption[];
  assets: Asset[];
  launch?: LaunchRecord;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AuditAction =
  | 'campaign.created'
  | 'brief.edited'
  | 'option.edited'
  | 'plan.approved'
  | 'asset.edited'
  | 'asset.regenerated'
  | 'asset.approved'
  | 'campaign.launched';

export interface AuditEntry {
  id: string;
  at: string;
  actor: { id: string; name: string; email: string; role: Role };
  action: AuditAction;
  campaignId: string;
  campaignTitle: string;
  target: { type: 'campaign' | 'brief' | 'option' | 'plan' | 'asset'; id: string; label: string };
  metadata: Record<string, unknown>;
}
