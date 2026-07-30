import type { ParsedRecord, RawCapture } from '../shared/models/job';

export interface PlatformAdapter {
  platform: string;
  matches(url: string, responseBody?: unknown): boolean;
  parse(capture: RawCapture): ParsedRecord[];
}
