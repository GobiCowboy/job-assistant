import { createLogger } from '../logging';
import { MESSAGE_TYPE, type RuntimeResponse } from '../shared/types/messages';
import type { ObservedCapture } from '../shared/models/job';
import { getSafeErrorMessage } from '../shared/utils/runtime';

const logger = createLogger();
const BRIDGE_SOURCE = 'job-collector-bridge';

function injectBridgeScript(): void {
  if (document.documentElement.dataset.jobCollectorBridgeInjected === 'true') {
    return;
  }

  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('page-bridge.js');
  script.dataset.jobCollectorBridge = 'true';
  script.onload = () => {
    script.remove();
  };

  (document.head || document.documentElement).appendChild(script);
  document.documentElement.dataset.jobCollectorBridgeInjected = 'true';
}

function isObservedCaptureMessage(data: unknown): data is { source: string; type: string; payload: ObservedCapture } {
  return Boolean(
    data &&
      typeof data === 'object' &&
      'source' in data &&
      'type' in data &&
      'payload' in data &&
      data.source === BRIDGE_SOURCE &&
      data.type === MESSAGE_TYPE.RAW_CAPTURE_OBSERVED
  );
}

function listenBridgeMessages(): void {
  window.addEventListener('message', (event) => {
    if (event.source !== window || !isObservedCaptureMessage(event.data)) {
      return;
    }

    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPE.RAW_CAPTURE_OBSERVED,
        payload: event.data.payload
      },
      (response: RuntimeResponse | undefined) => {
        const runtimeError = chrome.runtime.lastError;

        if (runtimeError) {
          logger.error({
            module: 'capture',
            action: 'forward_capture_failed',
            message: 'Failed to forward observed capture to background.',
            meta: {
              error: runtimeError.message
            }
          });
          return;
        }

        if (!response) {
          logger.warn({
            module: 'capture',
            action: 'forward_capture_empty_response',
            message: 'Background returned empty response for observed capture.'
          });
        }
      }
    );
  });
}

injectBridgeScript();
listenBridgeMessages();

logger.info({
  module: 'capture',
  action: 'content_loaded',
  message: 'Content script loaded and bridge injected.',
  meta: {
    url: window.location.href
  }
});

window.addEventListener('error', (event) => {
  logger.error({
    module: 'capture',
    action: 'content_error',
    message: 'Content script runtime error.',
    meta: {
      error: getSafeErrorMessage(event.error)
    }
  });
});

