import type { PlatformAdapter } from './types';
import { BOSS_PLATFORM, matchesBossUrl, parseBossCapture } from './boss';
import { matchesZhilianUrl, parseZhilianCapture } from './zhilian';

const PLATFORM_ADAPTERS: PlatformAdapter[] = [
  { platform: BOSS_PLATFORM, matches: matchesBossUrl, parse: parseBossCapture },
  { platform: 'zhilian', matches: matchesZhilianUrl, parse: parseZhilianCapture }
];

export function findPlatformAdapter(url: string, responseBody?: unknown): PlatformAdapter | undefined {
  return PLATFORM_ADAPTERS.find((adapter) => adapter.matches(url, responseBody));
}

export { BOSS_PLATFORM, detectBossCaptureKind, matchesBossUrl, parseBossCapture } from './boss';
export { detectZhilianCaptureKind, matchesZhilianUrl, parseZhilianCapture } from './zhilian';
export type { PlatformAdapter } from './types';
