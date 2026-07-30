import type { ParsedRecord, RawCapture } from '../shared/models/job';
import { findPlatformAdapter } from '../adapters';

export function parseRawCapture(capture: RawCapture): ParsedRecord[] {
  return findPlatformAdapter(capture.url, capture.responseBody)?.parse(capture) ?? [];
}
