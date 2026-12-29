import { LLMGenerator, askClaude } from './llm-generator';
import { TemplateGenerator } from './template-generator';
import type { CampaignGenerator } from './types';

export type { CampaignGenerator } from './types';

/** Templates unless a key is configured. This is the only place that chooses. */
export function createGenerator(): CampaignGenerator {
  const templates = new TemplateGenerator();
  return process.env.ANTHROPIC_API_KEY ? new LLMGenerator(askClaude(), templates) : templates;
}
