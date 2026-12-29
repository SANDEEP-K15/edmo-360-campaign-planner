import type { ChannelId } from '@/lib/domain/channels';
import type { AssetContent, Brief } from '@/lib/domain/schemas';
import type { GeneratorName } from '@/lib/domain/types';

export type DraftTarget = { kind: 'ad'; channel: ChannelId } | { kind: 'landing_page' } | { kind: 'registration_form' };

export interface DraftRequest {
  brief: Brief;
  target: DraftTarget;
  /** 0 for the first draft, then one higher per regenerate, to ask for different wording. */
  variant: number;
}

export interface Draft {
  content: AssetContent;
  generatedBy: GeneratorName;
  /** Explains to the user why a fallback was used. */
  note?: string;
}

/** The only way the app produces copy. The workflow does not know which implementation it has. */
export interface CampaignGenerator {
  generate(request: DraftRequest): Promise<Draft>;
}
