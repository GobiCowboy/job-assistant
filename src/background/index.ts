import { createLogger } from '../logging';
import { MESSAGE_TYPE, type RuntimeRequest, type RuntimeResponse } from '../shared/types/messages';
import type { RuntimeStats } from '../shared/models/job';
import { getSafeErrorMessage } from '../shared/utils/runtime';
import { createRuntimeStorage } from '../storage';
import { parseRawCapture } from '../parser';
import { createPlatformRawCapture } from '../capture';
import { PLATFORM } from '../shared/utils/jobs';
import { matchesZhilianUrl } from '../adapters/zhilian';
import type { CaptureDebugState } from '../shared/models/job';

const logger = createLogger();
const storage = createRuntimeStorage();

const DEFAULT_STATS: RuntimeStats = {
  totalJobs: 0,
  detailJobs: 0,
  missingDetails: 0
};

const DEFAULT_DEBUG_STATE: CaptureDebugState = {
  observedCaptureCount: 0,
  parsedRecordCount: 0,
  lastObservedUrl: '',
  lastObservedSource: '',
  lastError: '',
  recentObservedUrls: []
};

async function getAutoHoverEnabled(): Promise<boolean> {
  const result = await chrome.storage.local.get('autoHoverEnabled');
  return result.autoHoverEnabled === true;
}

async function getDebugState(): Promise<CaptureDebugState> {
  const result = await chrome.storage.local.get('captureDebugState');
  return {
    ...DEFAULT_DEBUG_STATE,
    ...(result.captureDebugState as Partial<CaptureDebugState> | undefined)
  };
}

async function updateDebugState(patch: Partial<CaptureDebugState>): Promise<void> {
  const currentState = await getDebugState();
  await chrome.storage.local.set({
    captureDebugState: {
      ...currentState,
      ...patch
    }
  });
}

async function getRuntimeState(): Promise<RuntimeResponse> {
  return {
    ok: true,
    autoHoverEnabled: await getAutoHoverEnabled(),
    stats: await storage.getRuntimeStats(),
    debug: await getDebugState()
  };
}

async function getJobsState(): Promise<RuntimeResponse> {
  return {
    ok: true,
    jobs: await storage.getJobs()
  };
}

async function clearAllData(): Promise<RuntimeResponse> {
  await storage.clearAll();
  await chrome.storage.local.set({
    captureDebugState: DEFAULT_DEBUG_STATE
  });

  logger.info({
    module: 'storage',
    action: 'all_data_cleared',
    message: 'Cleared all local runtime data.'
  });

  return {
    ok: true,
    cleared: true
  };
}

async function processObservedCapture(message: Extract<RuntimeRequest, { type: typeof MESSAGE_TYPE.RAW_CAPTURE_OBSERVED }>): Promise<void> {
  const debugState = await getDebugState();
  const nextRecentObservedUrls = [message.payload.url, ...debugState.recentObservedUrls.filter((url) => url !== message.payload.url)].slice(0, 8);

  await updateDebugState({
    observedCaptureCount: debugState.observedCaptureCount + 1,
    lastObservedUrl: message.payload.url,
    lastObservedSource: message.payload.source,
    lastError: '',
    recentObservedUrls: nextRecentObservedUrls
  });

  if (!matchesZhilianUrl(message.payload.url, message.payload.responseBody)) {
    logger.debug({
      module: 'capture',
      action: 'unmatched_capture_url',
      message: 'Observed a Zhilian API response outside current capture candidates.',
      meta: {
        url: message.payload.url,
        source: message.payload.source
      }
    });
    return;
  }

  const rawCapture = createPlatformRawCapture(PLATFORM.ZHILIAN, message.payload);
  await storage.saveRawCapture(rawCapture);

  logger.debug({
    module: 'capture',
    action: 'raw_captured',
    message: 'Observed matching network response.',
    meta: {
      platform: rawCapture.platform,
      source: rawCapture.source,
      url: rawCapture.url,
      rawCaptureId: rawCapture.id
    }
  });

  const parsedRecords = parseRawCapture(rawCapture);

  if (parsedRecords.length === 0) {
    logger.debug({
      module: 'parser',
      action: 'candidate_capture_unparsed',
      message: 'Saved a candidate capture but did not recognize it as a job list or detail payload.',
      meta: {
        platform: rawCapture.platform,
        source: rawCapture.source,
        url: rawCapture.url,
        rawCaptureId: rawCapture.id
      }
    });
    return;
  }

  await storage.saveParsedRecords(parsedRecords);
  await storage.upsertJobs(parsedRecords);
  await updateDebugState({
    parsedRecordCount: debugState.parsedRecordCount + parsedRecords.length
  });

  for (const record of parsedRecords) {
    logger.info({
      module: 'parser',
      action: record.type === 'job_detail' ? 'detail_parsed' : 'summary_parsed',
      message: 'Parsed job record from raw capture.',
      meta: {
        platform: record.platform,
        platformJobId: record.platformJobId,
        rawCaptureId: record.rawCaptureId
      }
    });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  logger.info({
    module: 'background',
    action: 'installed',
    message: 'Background service worker initialized.'
  });
});

chrome.runtime.onMessage.addListener((message: RuntimeRequest, _sender, sendResponse) => {
  void (async () => {
    try {
      if (message.type === MESSAGE_TYPE.PING) {
        sendResponse({
          ok: true,
          source: 'background'
        } satisfies RuntimeResponse);
        return;
      }

      if (message.type === MESSAGE_TYPE.GET_RUNTIME_STATE) {
        sendResponse(await getRuntimeState());
        return;
      }

      if (message.type === MESSAGE_TYPE.GET_JOBS) {
        sendResponse(await getJobsState());
        return;
      }

      if (message.type === MESSAGE_TYPE.CLEAR_ALL_DATA) {
        sendResponse(await clearAllData());
        return;
      }

      if (message.type === MESSAGE_TYPE.RAW_CAPTURE_OBSERVED) {
        await processObservedCapture(message);
        sendResponse({
          ok: true,
          accepted: true
        } satisfies RuntimeResponse);
      }
    } catch (error) {
      logger.error({
        module: 'background',
        action: 'runtime_message_failed',
        message: 'Failed to handle runtime message.',
        meta: {
          error: getSafeErrorMessage(error)
        }
      });

      sendResponse({
        ok: true,
        autoHoverEnabled: false,
        stats: DEFAULT_STATS,
        debug: {
          ...DEFAULT_DEBUG_STATE,
          lastError: getSafeErrorMessage(error)
        }
      } satisfies RuntimeResponse);
    }
  })();

  return true;
});

void storage.initialize().catch((error) => {
  logger.error({
    module: 'storage',
    action: 'initialize_failed',
    message: 'Failed to initialize IndexedDB runtime storage.',
    meta: {
      error: getSafeErrorMessage(error)
    }
  });
  void updateDebugState({
    lastError: getSafeErrorMessage(error)
  });
});
