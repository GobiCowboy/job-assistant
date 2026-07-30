import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('profile enhancement runtime', () => {
  it('keeps waiting beyond the default 30 seconds for a slow AI response', async () => {
    vi.useFakeTimers();
    const sendMessage = vi.fn();
    vi.stubGlobal('window', {
      setTimeout,
      clearTimeout
    });
    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage,
        lastError: undefined
      }
    });

    const { enhanceProfileModule } = await import('../../src/workbench/services/runtime');
    let state: 'pending' | 'resolved' | 'rejected' = 'pending';
    const request = enhanceProfileModule('work', '负责招聘产品设计')
      .then(() => { state = 'resolved'; })
      .catch(() => { state = 'rejected'; });

    await vi.advanceTimersByTimeAsync(30_001);
    expect(state).toBe('pending');
    expect(sendMessage).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(160_000);
    await request;
    expect(state).toBe('rejected');
  });

  it('lets the shared overlay stop waiting without waiting for the background callback', async () => {
    const sendMessage = vi.fn();
    vi.stubGlobal('window', {
      setTimeout,
      clearTimeout
    });
    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage,
        lastError: undefined
      }
    });

    const { enhanceProfileModule } = await import('../../src/workbench/services/runtime');
    const controller = new AbortController();
    const request = enhanceProfileModule('education', '本科教育经历', { signal: controller.signal });
    controller.abort();

    await expect(request).rejects.toMatchObject({
      name: 'AbortError',
      message: '用户已停止等待。'
    });
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
