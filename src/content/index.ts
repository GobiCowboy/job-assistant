import { createLogger } from '../logging';

const logger = createLogger();

logger.info({
  module: 'capture',
  action: 'content_loaded',
  message: 'Content script loaded on supported page.',
  meta: {
    url: window.location.href
  }
});

