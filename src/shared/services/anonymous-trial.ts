export interface AnonymousDeviceSignal {
  schemaVersion: 1;
  platform: string;
  browserMajor: string;
  language: string;
  timeZone: string;
  screen: string;
  hardwareConcurrency: number;
  deviceMemory: number;
  maxTouchPoints: number;
}

export interface OfficialTrialClaim {
  apiKey: string;
  restored: boolean;
  trialCredits: number;
  wallet: {
    accountId: string;
    keyPrefix: string;
    resource: string;
    balance: number;
  };
}

export type OfficialTrialStatus = 'claimed' | 'restored' | 'existing_key' | 'denied' | 'limited' | 'unavailable';

export class OfficialTrialClaimError extends Error {
  constructor(
    public readonly code: string,
    public readonly permanent: boolean
  ) {
    super(trialErrorMessage(code));
    this.name = 'OfficialTrialClaimError';
  }
}

type NavigatorSource = Pick<Navigator, 'language' | 'platform' | 'userAgent' | 'hardwareConcurrency' | 'maxTouchPoints'> & {
  deviceMemory?: number;
  userAgentData?: { platform?: string };
};

type ScreenSource = Pick<Screen, 'width' | 'height' | 'colorDepth'>;

export function collectAnonymousDeviceSignal(
  navigatorSource: NavigatorSource = navigator,
  screenSource: ScreenSource = screen,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
): AnonymousDeviceSignal {
  const dimensions = [screenSource.width, screenSource.height]
    .map((value) => Math.max(0, Math.round(value)))
    .sort((left, right) => left - right);
  return {
    schemaVersion: 1,
    platform: (navigatorSource.userAgentData?.platform || navigatorSource.platform || 'unknown').slice(0, 64),
    browserMajor: browserMajorVersion(navigatorSource.userAgent),
    language: (navigatorSource.language || 'unknown').slice(0, 32),
    timeZone: (timeZone || 'unknown').slice(0, 64),
    screen: `${dimensions[0]}x${dimensions[1]}x${Math.max(0, Math.round(screenSource.colorDepth))}`,
    hardwareConcurrency: boundedInteger(navigatorSource.hardwareConcurrency, 1024),
    deviceMemory: boundedInteger(navigatorSource.deviceMemory, 1024),
    maxTouchPoints: boundedInteger(navigatorSource.maxTouchPoints, 100)
  };
}

export async function claimOfficialAnonymousTrial(
  baseUrl: string,
  installId: string,
  device: AnonymousDeviceSignal
): Promise<OfficialTrialClaim> {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/job-assistant/trial`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ installId, device }),
    cache: 'no-store'
  });
  const payload = await response.json().catch(() => ({})) as Partial<OfficialTrialClaim> & { error?: string };
  if (!response.ok) {
    const code = payload.error || `TRIAL_HTTP_${response.status}`;
    throw new OfficialTrialClaimError(code, code === 'TRIAL_DEVICE_LIMIT_REACHED');
  }
  if (!payload.apiKey || !payload.wallet?.accountId || !payload.wallet.keyPrefix) {
    throw new OfficialTrialClaimError('INVALID_TRIAL_RESPONSE', false);
  }
  return payload as OfficialTrialClaim;
}

function browserMajorVersion(userAgent: string): string {
  return userAgent.match(/(?:Edg|Chrome|CriOS)\/(\d+)/)?.[1] || 'unknown';
}

function boundedInteger(value: number | undefined, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(0, Math.round(value)))
    : 0;
}

function trialErrorMessage(code: string): string {
  if (code === 'TRIAL_DEVICE_LIMIT_REACHED') return '这台设备已经领取过体验次数。';
  if (code === 'TRIAL_IP_LIMIT_REACHED') return '当前网络的体验领取次数已达到上限。';
  if (code === 'TRIAL_RATE_LIMITED') return '体验领取请求过于频繁，请稍后再试。';
  return '暂时无法领取体验次数。';
}
