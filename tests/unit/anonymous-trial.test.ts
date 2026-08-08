import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  claimOfficialAnonymousTrial,
  collectAnonymousDeviceSignal,
  OfficialTrialClaimError
} from '../../src/shared/services/anonymous-trial';
import { createOfficialTrialCoordinator } from '../../src/background/official-trial';
import type { AiSettings } from '../../src/shared/models/job';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('anonymous trial identity', () => {
  it('builds a lightweight stable signal without canvas, fonts, or raw user agent', () => {
    const signal = collectAnonymousDeviceSignal({
      language: 'zh-CN',
      platform: 'MacIntel',
      userAgent: 'Mozilla/5.0 Chrome/138.0.0.0 Safari/537.36',
      hardwareConcurrency: 10,
      maxTouchPoints: 0,
      deviceMemory: 8,
      userAgentData: { platform: 'macOS' }
    }, {
      width: 1728,
      height: 1117,
      colorDepth: 30
    }, 'Asia/Shanghai');

    expect(signal).toEqual({
      schemaVersion: 1,
      platform: 'macOS',
      browserMajor: '138',
      language: 'zh-CN',
      timeZone: 'Asia/Shanghai',
      screen: '1117x1728x30',
      hardwareConcurrency: 10,
      deviceMemory: 8,
      maxTouchPoints: 0
    });
    expect(JSON.stringify(signal)).not.toContain('Mozilla');
  });

  it('claims the fixed server-side trial and returns its wallet', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      apiKey: 'sk_live_trial',
      restored: false,
      trialCredits: 30,
      wallet: {
        accountId: 'acc_trial',
        keyPrefix: 'sk_live_trial',
        resource: 'job.assistant.credit',
        balance: 30
      }
    }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await claimOfficialAnonymousTrial(
      'https://model.example.invalid/v1/',
      '31e64bc5-08ef-487a-a8e2-2de12c4bd57c',
      createSignal()
    );

    expect(result.wallet.balance).toBe(30);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://model.example.invalid/v1/job-assistant/trial',
      expect.objectContaining({ method: 'POST', cache: 'no-store' })
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toEqual(expect.objectContaining({
      installId: '31e64bc5-08ef-487a-a8e2-2de12c4bd57c',
      device: createSignal()
    }));
    expect(body).not.toHaveProperty('credits');
  });

  it('marks only a used device as a permanent local denial', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: 'TRIAL_DEVICE_LIMIT_REACHED'
    }), { status: 403 })));

    const request = claimOfficialAnonymousTrial(
      'https://model.example.invalid/v1',
      '31e64bc5-08ef-487a-a8e2-2de12c4bd57c',
      createSignal()
    );
    await expect(request).rejects.toMatchObject({
      code: 'TRIAL_DEVICE_LIMIT_REACHED',
      permanent: true
    } satisfies Partial<OfficialTrialClaimError>);
  });

  it('saves the official trial without switching an active custom provider', async () => {
    const localValues: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => ({ ...localValues })),
          set: vi.fn(async (patch: Record<string, unknown>) => Object.assign(localValues, patch)),
          remove: vi.fn(async (keys: string[]) => keys.forEach((key) => delete localValues[key]))
        }
      }
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      apiKey: 'sk_live_trial',
      restored: false,
      trialCredits: 30,
      wallet: {
        accountId: 'acc_trial',
        keyPrefix: 'sk_live_trial',
        resource: 'job.assistant.credit',
        balance: 30
      }
    }), { status: 201 })));

    let saved: AiSettings | undefined;
    const initial = createCustomSettings();
    const ensureTrial = createOfficialTrialCoordinator({
      getAiSettings: async () => initial,
      saveAiSettings: async (settings) => { saved = settings; }
    }, { info: vi.fn(), warn: vi.fn() });

    await expect(ensureTrial(createSignal())).resolves.toMatchObject({ ok: true, claimed: true, trialStatus: 'claimed' });
    expect(saved?.activeMode).toBe('custom');
    expect(saved?.apiKey).toBe('custom-key');
    expect(saved?.officialProfile?.apiKey).toBe('sk_live_trial');
    expect(localValues.jobAssistantTrialInstallId).toEqual(expect.any(String));
  });

  it('reports an existing purchased wallet instead of silently pretending to grant a trial', async () => {
    const settings = createCustomSettings();
    settings.officialProfile = {
      ...settings.officialProfile!,
      apiKey: 'purchased-key',
      accountId: 'acc_paid',
      remainingCredits: 18
    };
    const ensureTrial = createOfficialTrialCoordinator({
      getAiSettings: async () => settings,
      saveAiSettings: async () => { throw new Error('should not save'); }
    }, { info: vi.fn(), warn: vi.fn() });

    await expect(ensureTrial(createSignal())).resolves.toMatchObject({
      ok: true,
      claimed: false,
      trialStatus: 'existing_key',
      settings
    });
  });
});

function createSignal() {
  return {
    schemaVersion: 1 as const,
    platform: 'macOS',
    browserMajor: '138',
    language: 'zh-CN',
    timeZone: 'Asia/Shanghai',
    screen: '1117x1728x30',
    hardwareConcurrency: 10,
    deviceMemory: 8,
    maxTouchPoints: 0
  };
}

function createCustomSettings(): AiSettings {
  const custom = {
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'custom-key',
    model: 'deepseek-v4-flash'
  };
  return {
    ...custom,
    activeMode: 'custom',
    customProfile: custom,
    officialProfile: {
      providerId: 'official',
      providerLabel: '求职助手',
      baseUrl: 'https://model.example.invalid/v1',
      apiKey: '',
      model: ''
    }
  };
}
