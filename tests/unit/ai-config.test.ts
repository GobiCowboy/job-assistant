import { describe, expect, it } from 'vitest';
import {
  activateAiProfile,
  getActiveAiMode,
  getAiModeDisplayLabel,
  getAiProfile,
  normalizeAiSettings,
  updateAiProfile
} from '../../src/shared/config/ai';
import type { AiSettings, OfficialAiProfile } from '../../src/shared/models/job';

describe('AI settings profiles', () => {
  it('migrates a legacy official configuration without losing its key', () => {
    const normalized = normalizeAiSettings({
      providerId: 'official',
      providerLabel: '求职助手次数',
      baseUrl: 'https://model.example.invalid/v1',
      apiKey: 'test-existing-key',
      model: ''
    });

    expect(normalized.activeMode).toBe('official');
    expect(normalized.officialProfile?.apiKey).toBe('test-existing-key');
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

  it('reports the currently active mode from normalized settings', () => {
    let settings = normalizeAiSettings(createOfficialSettings());
    expect(getActiveAiMode(settings)).toBe('official');

    settings = updateAiProfile(settings, 'custom', {
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'custom-key',
      model: 'deepseek-v4-flash'
    });
    settings = activateAiProfile(settings, 'custom');

    expect(getActiveAiMode(settings)).toBe('custom');
  });

  it('formats the active mode label for official and custom profiles', () => {
    let settings = normalizeAiSettings(createOfficialSettings());
    expect(getAiModeDisplayLabel(settings)).toBe('求职助手官方服务');

    settings = updateAiProfile(settings, 'custom', {
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'custom-key',
      model: 'deepseek-v4-flash'
    });
    settings = activateAiProfile(settings, 'custom');

    expect(getAiModeDisplayLabel(settings)).toBe('自定义模型-DeepSeek');
  });

  it('updates an inactive profile without changing the active mode', () => {
    let settings = normalizeAiSettings(createOfficialSettings());
    settings = updateAiProfile(settings, 'custom', {
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'custom-key',
      model: 'deepseek-v4-flash'
    });
    settings = activateAiProfile(settings, 'custom');

    const refreshed = updateAiProfile(settings, 'official', {
      connectionStatus: 'success',
      remainingCredits: 12
    });

    expect(getActiveAiMode(refreshed)).toBe('custom');
    expect((getAiProfile(refreshed, 'official') as OfficialAiProfile).remainingCredits).toBe(12);
    expect(getAiModeDisplayLabel(refreshed)).toBe('自定义模型-DeepSeek');
  });

});

function createOfficialSettings(): AiSettings {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: 'https://model.example.invalid/v1',
    apiKey: 'test-existing-key',
    model: '',
    activeMode: 'official'
  };
}
