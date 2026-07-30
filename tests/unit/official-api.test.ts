import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestOfficialCapability } from '../../src/shared/services/official-api';
import type { AiSettings } from '../../src/shared/models/job';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('official API wallet reporting', () => {
  it('reports the remaining balance from every successful response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      result: { ok: true },
      wallet: { accountId: 'acc_1', keyPrefix: 'test_1234', balance: 9 }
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

  it('waits for an identical in-flight request and reuses its cached result', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: 'REQUEST_IN_PROGRESS',
        wallet: { balance: 9 }
      }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        result: { scoreOverall: 4.5 },
        wallet: { balance: 9 }
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const request = requestOfficialCapability(
      createSettings(),
      'job-analysis',
      {},
      { requestId: 'same-request', timeoutMs: 5_000 }
    );
    await vi.advanceTimersByTimeAsync(750);

    await expect(request).resolves.toEqual({ scoreOverall: 4.5 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstHeaders = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    const secondHeaders = fetchMock.mock.calls[1][1]?.headers as Record<string, string>;
    expect(secondHeaders['X-Request-Id']).toBe(firstHeaders['X-Request-Id']);
  });
});

function createSettings(): AiSettings {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: 'https://model.example.invalid/v1',
    apiKey: 'test-api-key',
    model: ''
  };
}
