import type { ObservedCapture, RawCapture } from '../shared/models/job';
import { createRawCapture } from '../shared/utils/jobs';

export function createPlatformRawCapture(platform: string, observed: ObservedCapture): RawCapture {
  return createRawCapture(platform, observed);
}
