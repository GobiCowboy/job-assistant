import { createLogger } from '../logging';
import { MESSAGE_TYPE } from '../shared/types/messages';
import { getSafeErrorMessage } from '../shared/utils/runtime';

declare global {
  interface Window {
    __jobCollectorBridgeInstalled?: boolean;
  }
}

const BRIDGE_SOURCE = 'job-collector-bridge';
const logger = createLogger();

function shouldCaptureUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url, window.location.origin);
      const isSupportedRecruitmentHost =
        parsedUrl.hostname === 'fe-api.zhaopin.com' ||
        parsedUrl.hostname.endsWith('.zhaopin.com');
      const isBossApiHost = parsedUrl.hostname === 'www.zhipin.com' || parsedUrl.hostname.endsWith('.zhipin.com');

      if (!isSupportedRecruitmentHost && !isBossApiHost) {
        return false;
      }

      return parsedUrl.pathname.startsWith('/c/i/') || parsedUrl.pathname.startsWith('/wapi/zpgeek/');
  } catch {
    return false;
  }
}

function emitObservedCapture(payload: {
  url: string;
  method: string;
  responseType: string;
  responseBody: unknown;
  source: 'fetch' | 'xhr';
}): void {
  window.postMessage(
    {
      source: BRIDGE_SOURCE,
      type: MESSAGE_TYPE.RAW_CAPTURE_OBSERVED,
      payload
    },
    window.location.origin
  );
}

async function safelyReadFetchBody(response: Response): Promise<string | null> {
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('application/json')) {
    return null;
  }

  try {
    return await response.clone().text();
  } catch {
    return null;
  }
}

function installFetchInterceptor(): void {
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (...args) => {
    const response = await originalFetch(...args);

    try {
      const url = response.url || String(args[0]);

      if (!shouldCaptureUrl(url)) {
        return response;
      }

      const body = await safelyReadFetchBody(response);

      if (body !== null) {
        emitObservedCapture({
          url,
          method: args[1]?.method ?? 'GET',
          responseType: 'json',
          responseBody: body,
          source: 'fetch'
        });
      }
    } catch (error) {
      logger.warn({
        module: 'capture',
        action: 'fetch_capture_failed',
        message: 'Page bridge failed to read fetch response.',
        meta: {
          error: getSafeErrorMessage(error)
        }
      });
    }

    return response;
  };
}

function installXhrInterceptor(): void {
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function patchedOpen(
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null
  ) {
    Reflect.set(this, '__jobCollectorMethod', method);
    Reflect.set(this, '__jobCollectorUrl', String(url));

    return originalOpen.call(this, method, url, async ?? true, username ?? null, password ?? null);
  };

  XMLHttpRequest.prototype.send = function patchedSend(body?: Document | XMLHttpRequestBodyInit | null) {
    this.addEventListener(
      'loadend',
      () => {
        try {
          const responseUrl = this.responseURL || Reflect.get(this, '__jobCollectorUrl');

          if (!responseUrl || !shouldCaptureUrl(String(responseUrl))) {
            return;
          }

          let responseBody: unknown = null;

          if (this.responseType === '' || this.responseType === 'text') {
            responseBody = this.responseText;
          } else if (this.responseType === 'json') {
            responseBody = JSON.stringify(this.response);
          }

          if (!responseBody) {
            return;
          }

          emitObservedCapture({
            url: String(responseUrl),
            method: String(Reflect.get(this, '__jobCollectorMethod') ?? 'GET'),
            responseType: this.responseType || 'text',
            responseBody,
            source: 'xhr'
          });
        } catch (error) {
          logger.warn({
            module: 'capture',
            action: 'xhr_capture_failed',
            message: 'Page bridge failed to read XHR response.',
            meta: {
              error: getSafeErrorMessage(error)
            }
          });
        }
      },
      { once: true }
    );

    return originalSend.call(this, body);
  };
}

if (!window.__jobCollectorBridgeInstalled) {
  window.__jobCollectorBridgeInstalled = true;
  installFetchInterceptor();
  installXhrInterceptor();
}
