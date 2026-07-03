import { createLogger } from '../logging';
import { MESSAGE_TYPE, type RuntimeRequest, type RuntimeResponse } from '../shared/types/messages';
import type { RuntimeStats } from '../shared/models/job';
import { getSafeErrorMessage } from '../shared/utils/runtime';

const logger = createLogger();

const DEFAULT_STATS: RuntimeStats = {
  totalJobs: 0,
  detailJobs: 0,
  missingDetails: 0
};

async function getAutoHoverEnabled(): Promise<boolean> {
  const result = await chrome.storage.local.get('autoHoverEnabled');
  return result.autoHoverEnabled === true;
}

async function getRuntimeState(): Promise<RuntimeResponse> {
  return {
    ok: true,
    autoHoverEnabled: await getAutoHoverEnabled(),
    stats: DEFAULT_STATS
  };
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
        stats: DEFAULT_STATS
      } satisfies RuntimeResponse);
    }
  })();

  return true;
});

