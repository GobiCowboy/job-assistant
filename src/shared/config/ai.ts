import type { AiSettings } from '../models/job';

export const AI_PROVIDER_CONFIG: AiSettings = __JOB_COLLECTOR_AI_CONFIG__;

export function hasAiProviderConfig(config: AiSettings): boolean {
  return Boolean(config.providerId && config.baseUrl && config.apiKey && config.model);
}
