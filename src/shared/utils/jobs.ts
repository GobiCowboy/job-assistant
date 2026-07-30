import type { CaptureKind, JobDetail, JobSummary, ObservedCapture, RawCapture } from '../models/job';

export const PLATFORM = {
  ZHILIAN: 'zhilian',
  BOSS: 'boss'
} as const;

export function createJobId(platform: string, platformJobId: string): string {
  return `${platform}:${platformJobId}`;
}

export function createParsedRecordId(rawCaptureId: string, type: string, platformJobId: string): string {
  return `${rawCaptureId}:${type}:${platformJobId}`;
}

export function createRawCapture(platform: string, observed: ObservedCapture): RawCapture {
  return {
    id: crypto.randomUUID(),
    platform,
    url: observed.url,
    method: observed.method,
    responseType: observed.responseType,
    responseBody: observed.responseBody,
    capturedAt: new Date().toISOString(),
    source: observed.source
  };
}

export function normalizeWelfareLabel(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (typeof item === 'string') {
        return item.trim();
      }

      if (item && typeof item === 'object' && 'value' in item && typeof item.value === 'string') {
        return item.value.trim();
      }

      return '';
    })
    .filter(Boolean);
}

export function normalizeSkillLabel(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (typeof item === 'string') {
        return item.trim();
      }

      if (item && typeof item === 'object' && 'value' in item && typeof item.value === 'string') {
        return item.value.trim();
      }

      return '';
    })
    .filter(Boolean);
}

export function isJobSummary(payload: JobSummary | JobDetail): payload is JobSummary {
  return !('description' in payload);
}

export function isCaptureKind(value: string): value is CaptureKind {
  return value === 'job_list' || value === 'job_detail';
}
