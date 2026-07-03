import type { ParsedRecord, RawCapture } from '../shared/models/job';
import { matchesZhilianUrl, parseZhilianCapture } from '../adapters/zhilian';

export function parseRawCapture(capture: RawCapture): ParsedRecord[] {
  if (matchesZhilianUrl(capture.url, capture.responseBody)) {
    return parseZhilianCapture(capture);
  }

  return [];
}
