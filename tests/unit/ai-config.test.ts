import { describe, expect, it } from 'vitest';
import { activateAiProfile, getAiProfile, normalizeAiSettings, updateAiProfile } from '../../src/shared/config/ai';
import type { AiSettings, OfficialAiProfile } from '../../src/shared/models/job';

describe('AI settings profiles', () => {
  it('migrates a legacy official configuration without losing its key', () => {
    const normalized = normalizeAiSettings({
      providerId: 'official',
      providerLabel: '求职助手次数',
      baseUrl: 'https://model-api.gobicowboy.cn/v1',
      apiKey: 'sk_live_existing',
      model: ''
    });

    expect(normalized.activeMode).toBe('official');
    expect(normalized.officialProfile?.apiKey).toBe('sk_live_existing');
    expect(normalized.customProfile?.providerId).toBe('deepseek');
  });

  it('preserves the official wallet when custom mode is activated', () => {
    let settings = normalizeAiSettings(createOfficialSettings());
    settings = updateAiProfile(settings, 'official', {
      accountId: 'acc_123',
      remainingCredits: 18,
      connectionStatus: 'success'
    });
    settings = updateAiProfile(settings, 'custom', {
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'custom-key',
      model: 'deepseek-v4-flash'
    });
    settings = activateAiProfile(settings, 'custom');

    expect(settings.providerId).toBe('deepseek');
    expect((getAiProfile(settings, 'official') as OfficialAiProfile).remainingCredits).toBe(18);
    expect((getAiProfile(settings, 'official') as OfficialAiProfile).accountId).toBe('acc_123');
  });
});

function createOfficialSettings(): AiSettings {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: 'https://model-api.gobicowboy.cn/v1',
    apiKey: 'sk_live_existing',
    model: '',
    activeMode: 'official'
  };
}
