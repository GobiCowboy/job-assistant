import { getAiProfile, updateAiProfile } from '../shared/config/ai';
import type { AiSettings } from '../shared/models/job';
import {
  claimOfficialAnonymousTrial,
  OfficialTrialClaimError,
  type AnonymousDeviceSignal
} from '../shared/services/anonymous-trial';
import type { RuntimeResponse } from '../shared/types/messages';

interface TrialStorage {
  getAiSettings(): Promise<AiSettings>;
  saveAiSettings(settings: AiSettings): Promise<void>;
}

interface TrialLogger {
  info(entry: LogEntry): void;
  warn(entry: LogEntry): void;
}

interface LogEntry {
  module: string;
  action: string;
  message: string;
  meta?: Record<string, unknown>;
}

const INSTALL_ID_KEY = 'jobAssistantTrialInstallId';
const DENIED_KEY = 'jobAssistantTrialDenied';
const NEXT_ATTEMPT_AT_KEY = 'jobAssistantTrialNextAttemptAt';
const RETRY_DELAY_MS = 60 * 60 * 1000;

export function createOfficialTrialCoordinator(storage: TrialStorage, logger: TrialLogger) {
  let activeClaim: Promise<RuntimeResponse> | undefined;

  return async (device: AnonymousDeviceSignal): Promise<RuntimeResponse> => {
    if (activeClaim) return activeClaim;
    activeClaim = runClaim(storage, logger, device).finally(() => {
      activeClaim = undefined;
    });
    return activeClaim;
  };
}

async function runClaim(
  storage: TrialStorage,
  logger: TrialLogger,
  device: AnonymousDeviceSignal
): Promise<RuntimeResponse> {
  const current = await storage.getAiSettings();
  const official = getAiProfile(current, 'official');
  if (official.apiKey) return { ok: true, claimed: false, settings: current };

  const local = await chrome.storage.local.get([INSTALL_ID_KEY, DENIED_KEY, NEXT_ATTEMPT_AT_KEY]);
  if (local[DENIED_KEY] === true || Number(local[NEXT_ATTEMPT_AT_KEY] || 0) > Date.now()) {
    return { ok: true, claimed: false, settings: current };
  }

  const installId = typeof local[INSTALL_ID_KEY] === 'string'
    ? local[INSTALL_ID_KEY]
    : crypto.randomUUID();
  if (local[INSTALL_ID_KEY] !== installId) {
    await chrome.storage.local.set({ [INSTALL_ID_KEY]: installId });
  }

  try {
    const trial = await claimOfficialAnonymousTrial(official.baseUrl, installId, device);
    const timestamp = new Date().toISOString();
    const next = updateAiProfile(current, 'official', {
      apiKey: trial.apiKey,
      accountId: trial.wallet.accountId,
      keyPrefix: trial.wallet.keyPrefix,
      remainingCredits: trial.wallet.balance,
      creditsUpdatedAt: timestamp,
      connectionStatus: 'success',
      lastTestedAt: timestamp,
      lastTestError: ''
    });
    await storage.saveAiSettings(next);
    await chrome.storage.local.remove([DENIED_KEY, NEXT_ATTEMPT_AT_KEY]);
    logger.info({
      module: 'analysis',
      action: trial.restored ? 'official_trial_restored' : 'official_trial_claimed',
      message: trial.restored ? 'Restored the existing anonymous trial wallet.' : 'Claimed the anonymous trial wallet.',
      meta: { trialCredits: trial.trialCredits }
    });
    return { ok: true, claimed: !trial.restored, settings: next };
  } catch (error) {
    const claimError = error instanceof OfficialTrialClaimError ? error : undefined;
    if (claimError?.permanent) {
      await chrome.storage.local.set({ [DENIED_KEY]: true });
    } else {
      await chrome.storage.local.set({ [NEXT_ATTEMPT_AT_KEY]: Date.now() + RETRY_DELAY_MS });
    }
    logger.warn({
      module: 'analysis',
      action: 'official_trial_unavailable',
      message: 'Anonymous trial was not available; workbench startup continues.',
      meta: { code: claimError?.code ?? 'TRIAL_REQUEST_FAILED' }
    });
    return { ok: true, claimed: false, settings: current };
  }
}
