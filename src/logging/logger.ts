export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEvent {
  level: LogLevel;
  module: string;
  action: string;
  message: string;
  meta?: Record<string, unknown>;
}

export interface Logger {
  debug(event: Omit<LogEvent, 'level'>): void;
  info(event: Omit<LogEvent, 'level'>): void;
  warn(event: Omit<LogEvent, 'level'>): void;
  error(event: Omit<LogEvent, 'level'>): void;
}

const SENSITIVE_KEYS = new Set([
  'cookie',
  'cookies',
  'authorization',
  'token',
  'requestHeaders',
  'responseBody',
  'description',
  'jd'
]);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(meta).map(([key, value]) => {
      if (SENSITIVE_KEYS.has(key)) {
        return [key, '[redacted]'];
      }

      return [key, value];
    })
  );
}

function writeLog(level: LogLevel, event: Omit<LogEvent, 'level'>): void {
  const payload: LogEvent = {
    level,
    ...event,
    meta: sanitizeMeta(event.meta)
  };

  const prefix = `[job-collector][${payload.module}][${payload.action}]`;
  const consoleMethod = level === 'debug' ? console.debug : console[level];

  consoleMethod(prefix, payload.message, payload.meta ?? {});
}

export function createLogger(): Logger {
  return {
    debug: (event) => writeLog('debug', event),
    info: (event) => writeLog('info', event),
    warn: (event) => writeLog('warn', event),
    error: (event) => writeLog('error', event)
  };
}

export { sanitizeMeta };

