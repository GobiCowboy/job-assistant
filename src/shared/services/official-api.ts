import type { AiSettings } from '../models/job';

export interface OfficialWalletSnapshot {
  accountId?: string;
  keyPrefix?: string;
  remainingCredits?: number;
  updatedAt: string;
}

export type OfficialWalletReporter = (snapshot: OfficialWalletSnapshot) => void | Promise<void>;

interface OfficialPayload {
  result?: unknown;
  error?: string;
  balance?: number;
  wallet?: {
    accountId?: string;
    keyPrefix?: string;
    balance?: number;
  };
  usage?: { remaining?: number };
  balances?: Array<{ resource: string; balance: number }>;
}

export async function fetchOfficialWallet(settings: AiSettings): Promise<OfficialWalletSnapshot> {
  const response = await fetch(`${settings.baseUrl.replace(/\/$/, '')}/wallet`, {
    headers: { Authorization: `Bearer ${settings.apiKey}` },
    cache: 'no-store'
  });
  const payload = await response.json().catch(() => ({})) as OfficialPayload;
  if (!response.ok) throw createOfficialError(response.status, payload.error);
  const balance = payload.wallet?.balance
    ?? payload.balances?.find((item) => item.resource === 'job.assistant.credit')?.balance;
  return {
    accountId: payload.wallet?.accountId,
    keyPrefix: payload.wallet?.keyPrefix,
    remainingCredits: balance,
    updatedAt: new Date().toISOString()
  };
}

export async function requestOfficialCapability(
  settings: AiSettings,
  capability: string,
  body: Record<string, unknown>,
  options: {
    requestId?: string;
    timeoutMs?: number;
    onWalletUpdate?: OfficialWalletReporter;
  } = {}
): Promise<unknown> {
  const timeoutMs = options.timeoutMs ?? 90_000;
  const requestId = options.requestId ?? crypto.randomUUID();
  const endpoint = `${settings.baseUrl.replace(/\/$/, '')}/${capability}`;
  const deadline = Date.now() + timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    while (true) {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.apiKey}`,
          'X-Request-Id': requestId
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({})) as OfficialPayload;
      const headerBalance = parseBalance(response.headers.get('X-Credits-Remaining'));
      const remainingCredits = headerBalance
        ?? payload.wallet?.balance
        ?? payload.usage?.remaining
        ?? payload.balance;
      if (remainingCredits !== undefined) {
        await reportWalletSafely(options.onWalletUpdate, {
          accountId: payload.wallet?.accountId,
          keyPrefix: payload.wallet?.keyPrefix,
          remainingCredits,
          updatedAt: new Date().toISOString()
        });
      }

      if (response.status === 409 && payload.error === 'REQUEST_IN_PROGRESS' && Date.now() + 750 < deadline) {
        await waitForRetry(750, controller.signal);
        continue;
      }
      if (!response.ok) throw createOfficialError(response.status, payload.error);
      if (!payload.result) throw new Error('官方服务没有返回业务结果。');
      return payload.result;
    }
  } catch (cause) {
    if (cause instanceof Error && (cause.name === 'AbortError' || /aborted/i.test(cause.message))) {
      throw new Error(`请求超时（${Math.round(timeoutMs / 1000)} 秒）。请稍后重试。`);
    }
    throw cause;
  } finally {
    clearTimeout(timer);
  }
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, delayMs);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}

function createOfficialError(status: number, detail?: string): Error {
  if (status === 402 || detail === 'INSUFFICIENT_CREDITS') {
    return new Error('求职助手次数已用完，请先购买次数后再试。');
  }
  if (status === 401) {
    return new Error('求职助手凭证无效或尚未激活，请检查凭证或支付状态。');
  }
  if (status === 409 || detail === 'REQUEST_IN_PROGRESS') {
    return new Error('同一请求仍在处理中，请稍后重试。');
  }
  return new Error(detail || `官方服务请求失败（${status}）`);
}

function parseBalance(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

async function reportWalletSafely(
  reporter: OfficialWalletReporter | undefined,
  snapshot: OfficialWalletSnapshot
): Promise<void> {
  if (!reporter) return;
  try {
    await reporter(snapshot);
  } catch {
    // 余额展示失败不能覆盖已经成功的业务响应。
  }
}
