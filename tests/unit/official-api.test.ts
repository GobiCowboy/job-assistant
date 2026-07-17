import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestOfficialCapability } from '../../src/shared/services/official-api';
import type { AiSettings } from '../../src/shared/models/job';

afterEach(() => vi.unstubAllGlobals());

describe('official API wallet reporting', () => {
  it('reports the remaining balance from every successful response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      result: { ok: true },
      wallet: { accountId: 'acc_1', keyPrefix: 'sk_live_1234', balance: 9 }
    }), { status: 200, headers: { 'X-Credits-Remaining': '9' } })));
    const reporter = vi.fn();

    await expect(requestOfficialCapability(createSettings(), 'job-analysis', {}, { onWalletUpdate: reporter })).resolves.toEqual({ ok: true });
    expect(reporter).toHaveBeenCalledWith(expect.objectContaining({ remainingCredits: 9 }));
  });

  it('persists zero before showing the purchase reminder', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: 'INSUFFICIENT_CREDITS',
      wallet: { balance: 0 }
    }), { status: 402, headers: { 'X-Credits-Remaining': '0' } })));
    const reporter = vi.fn();

    await expect(requestOfficialCapability(createSettings(), 'job-analysis', {}, { onWalletUpdate: reporter }))
      .rejects.toThrow('求职助手次数已用完');
    expect(reporter).toHaveBeenCalledWith(expect.objectContaining({ remainingCredits: 0 }));
  });
});

function createSettings(): AiSettings {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: 'https://model-api.gobicowboy.cn/v1',
    apiKey: 'sk_live_test',
    model: ''
  };
}
