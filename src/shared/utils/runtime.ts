export function getSafeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (isPlainObject(error)) {
    if (typeof error.message === 'string' && error.message) {
      return error.message;
    }

    try {
      return JSON.stringify(error);
    } catch {
      return '[object Object]';
    }
  }

  return String(error);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
