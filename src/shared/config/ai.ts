import type { AiSettings } from '../models/job';

export const AI_PROVIDER_CONFIG: AiSettings = __JOB_COLLECTOR_AI_CONFIG__;

export function isOfficialProvider(config: AiSettings): boolean {
  return config.providerId === 'official' || config.baseUrl.startsWith('https://model-api.gobicowboy.cn');
}

export function hasAiProviderConfig(config: AiSettings): boolean {
  return Boolean(
    config.providerId &&
    config.baseUrl &&
    config.apiKey &&
    (isOfficialProvider(config) || config.model)
  );
}
