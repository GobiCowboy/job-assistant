(function () {
  const MESSAGE_TYPE = {
    RAW_CAPTURE_OBSERVED: 'raw_capture_observed'
  };

  const BRIDGE_SOURCE = 'job-collector-bridge';

  function log(level, action, message, meta) {
    const payload = meta || {};
    const prefix = `[job-collector][capture][${action}]`;
    const method = level === 'debug' ? console.debug : console[level];
    method(prefix, message, payload);
  }

  function injectBridgeScript() {
    if (document.documentElement.dataset.jobCollectorBridgeInjected === 'true') {
      return;
    }

    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('page-bridge.js');
    script.dataset.jobCollectorBridge = 'true';
    script.onload = function () {
      script.remove();
    };

    (document.head || document.documentElement).appendChild(script);
    document.documentElement.dataset.jobCollectorBridgeInjected = 'true';
  }

  function isObservedCaptureMessage(data) {
    return Boolean(
      data &&
        typeof data === 'object' &&
        data.source === BRIDGE_SOURCE &&
        data.type === MESSAGE_TYPE.RAW_CAPTURE_OBSERVED &&
        data.payload
    );
  }

  function listenBridgeMessages() {
    window.addEventListener('message', function (event) {
      if (event.source !== window || !isObservedCaptureMessage(event.data)) {
        return;
      }

      chrome.runtime.sendMessage(
        {
          type: MESSAGE_TYPE.RAW_CAPTURE_OBSERVED,
          payload: event.data.payload
        },
        function (response) {
          const runtimeError = chrome.runtime.lastError;

          if (runtimeError) {
            log('error', 'forward_capture_failed', 'Failed to forward observed capture to background.', {
              error: runtimeError.message
            });
            return;
          }

          if (!response) {
            log(
              'warn',
              'forward_capture_empty_response',
              'Background returned empty response for observed capture.'
            );
          }
        }
      );
    });
  }

  injectBridgeScript();
  listenBridgeMessages();

  log('info', 'content_loaded', 'Content script loaded and bridge injected.', {
    url: window.location.href
  });

  window.addEventListener('error', function (event) {
    log('error', 'content_error', 'Content script runtime error.', {
      error: event.error instanceof Error ? event.error.message : String(event.error)
    });
  });
})();
