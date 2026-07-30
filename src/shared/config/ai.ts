import type {
  AiProviderProfile,
  AiSettings,
  AiSettingsMode,
  OfficialAiProfile
} from '../models/job';
import { OFFICIAL_MODEL_BASE_URL, OFFICIAL_MODEL_ORIGIN } from './endpoints';

export const AI_PROVIDER_CONFIG: AiSettings = __JOB_COLLECTOR_AI_CONFIG__;

const OFFICIAL_PROFILE_DEFAULT: OfficialAiProfile = {
  providerId: 'official',
  providerLabel: '求职助手',
  baseUrl: OFFICIAL_MODEL_BASE_URL,
  apiKey: '',
  model: '',
  connectionStatus: 'untested'
};

const CUSTOM_PROFILE_DEFAULT: AiProviderProfile = {
  providerId: 'deepseek',
  providerLabel: 'DeepSeek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-v4-flash',
  connectionStatus: 'untested'
};

export function isOfficialProvider(config: AiSettings): boolean {
  return config.providerId === 'official' || config.baseUrl.startsWith(OFFICIAL_MODEL_ORIGIN);
}

export function hasAiProviderConfig(config: AiSettings): boolean {
  return Boolean(
    config.providerId &&
    config.baseUrl &&
    config.apiKey &&
    (isOfficialProvider(config) || config.model)
  );
}

export function getActiveAiMode(settings: AiSettings): AiSettingsMode {
  return normalizeAiSettings(settings).activeMode ?? 'official';
}

export function getAiModeDisplayLabel(settings: AiSettings, mode: AiSettingsMode = getActiveAiMode(settings)): string {
  if (mode === 'official') {
    return '求职助手官方服务';
  }

  const profile = getAiProfile(settings, 'custom') as AiProviderProfile;
  return `自定义模型-${profile.providerLabel || '未命名模型'}`;
}

export function normalizeAiSettings(config: AiSettings): AiSettings {
  const activeMode: AiSettingsMode = config.activeMode
    ?? (isOfficialProvider(config) ? 'official' : 'custom');
  const flatProfile = pickProviderProfile(config);
  const officialProfile: OfficialAiProfile = {
    ...OFFICIAL_PROFILE_DEFAULT,
    ...config.officialProfile,
    ...(activeMode === 'official' ? flatProfile : {})
  };
  const customProfile: AiProviderProfile = {
    ...CUSTOM_PROFILE_DEFAULT,
    ...config.customProfile,
    ...(activeMode === 'custom' ? flatProfile : {})
  };
  const activeProfile = activeMode === 'official' ? officialProfile : customProfile;

  return {
    ...config,
    ...activeProfile,
    activeMode,
    officialProfile,
    customProfile
  };
}

export function getAiProfile(settings: AiSettings, mode: AiSettingsMode): OfficialAiProfile | AiProviderProfile {
  const normalized = normalizeAiSettings(settings);
  return mode === 'official' ? normalized.officialProfile! : normalized.customProfile!;
}

export function updateAiProfile(
  settings: AiSettings,
  mode: AiSettingsMode,
  patch: Partial<OfficialAiProfile>
): AiSettings {
  const normalized = normalizeAiSettings(settings);
  const profile = { ...getAiProfile(normalized, mode), ...patch };
  const next = mode === 'official'
    ? { ...normalized, officialProfile: profile as OfficialAiProfile }
    : { ...normalized, customProfile: profile as AiProviderProfile };
  return normalized.activeMode === mode ? { ...next, ...pickProviderProfile(profile) } : next;
}

export function activateAiProfile(settings: AiSettings, mode: AiSettingsMode): AiSettings {
  const normalized = normalizeAiSettings(settings);
  const profile = getAiProfile(normalized, mode);
  return {
    ...normalized,
    ...pickProviderProfile(profile),
    activeMode: mode
  };
}

function pickProviderProfile(profile: AiProviderProfile): AiProviderProfile {
  return {
    providerId: profile.providerId,
    providerLabel: profile.providerLabel,
    baseUrl: profile.baseUrl,
    apiKey: profile.apiKey,
    model: profile.model,
    connectionStatus: profile.connectionStatus,
    lastTestedAt: profile.lastTestedAt,
    lastTestError: profile.lastTestError
  };
}
