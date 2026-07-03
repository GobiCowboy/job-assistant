import type { RawCapture } from '../shared/models/job';

export function createRawCapture(input: Omit<RawCapture, 'id' | 'capturedAt'>): RawCapture {
  return {
    ...input,
    id: crypto.randomUUID(),
    capturedAt: new Date().toISOString()
  };
}

