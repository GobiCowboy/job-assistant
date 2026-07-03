import type { CaptureKind, JobDetail, JobSummary, ParsedRecord, RawCapture } from '../../shared/models/job';
import { createParsedRecordId, normalizeSkillLabel, normalizeWelfareLabel, PLATFORM } from '../../shared/utils/jobs';
import { isPlainObject } from '../../shared/utils/runtime';

const API_PREFIX = '/c/i/';
const SEARCH_PREFIX = '/c/i/search/';
const LIST_PATH = '/c/i/search/positions';
const DETAIL_PATH = '/c/i/jobs/position-detail-new';

function parseJsonBody(responseBody: unknown): unknown {
  if (typeof responseBody === 'string') {
    try {
      return JSON.parse(responseBody);
    } catch {
      return null;
    }
  }

  return responseBody;
}

function getString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

function getNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number') {
      return value;
    }
  }

  return undefined;
}

function findSummaryCandidates(data: unknown): Record<string, unknown>[] {
  if (!isPlainObject(data)) {
    return [];
  }

  const candidateKeys = ['list', 'positions', 'positionList', 'results', 'items'];

  for (const key of candidateKeys) {
    const value = data[key];
    if (!Array.isArray(value)) {
      continue;
    }

    const candidates = value.filter((item): item is Record<string, unknown> => {
      if (!isPlainObject(item)) {
        return false;
      }

      return Boolean(
        getString(item, ['positionNumber', 'number']) &&
          getString(item, ['positionName', 'name', 'jobName'])
      );
    });

    if (candidates.length > 0) {
      return candidates;
    }
  }

  for (const value of Object.values(data)) {
    if (Array.isArray(value)) {
      const nestedCandidates = value.filter((item): item is Record<string, unknown> => {
        if (!isPlainObject(item)) {
          return false;
        }

        return Boolean(
          getString(item, ['positionNumber', 'number']) &&
            getString(item, ['positionName', 'name', 'jobName'])
        );
      });

      if (nestedCandidates.length > 0) {
        return nestedCandidates;
      }
    }
  }

  return [];
}

function isZhilianApiUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname.endsWith('zhaopin.com') && parsedUrl.pathname.startsWith(API_PREFIX);
  } catch {
    return false;
  }
}

function detectCaptureKindFromBody(body: unknown): CaptureKind | null {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    return null;
  }

  const detail = isPlainObject(body.data.detailedPosition) ? body.data.detailedPosition : null;

  if (detail && getString(detail, ['positionNumber', 'number'])) {
    return 'job_detail';
  }

  if (findSummaryCandidates(body.data).length > 0) {
    return 'job_list';
  }

  return null;
}

export function detectZhilianCaptureKind(url: string, responseBody?: unknown): CaptureKind | null {
  if (!isZhilianApiUrl(url)) {
    return null;
  }

  try {
    const parsedUrl = new URL(url);

    if (parsedUrl.pathname === LIST_PATH) {
      return 'job_list';
    }

    if (parsedUrl.pathname === DETAIL_PATH) {
      return 'job_detail';
    }

    const parsedBody = parseJsonBody(responseBody);
    return detectCaptureKindFromBody(parsedBody);
  } catch {
    return null;
  }
}

export function matchesZhilianUrl(url: string, responseBody?: unknown): boolean {
  if (!isZhilianApiUrl(url)) {
    return false;
  }

  try {
    const parsedUrl = new URL(url);

    if (
      parsedUrl.pathname === LIST_PATH ||
      parsedUrl.pathname === DETAIL_PATH ||
      parsedUrl.pathname.startsWith(SEARCH_PREFIX)
    ) {
      return true;
    }
  } catch {
    return false;
  }

  const parsedBody = parseJsonBody(responseBody);
  return detectCaptureKindFromBody(parsedBody) !== null;
}

function parseSummaryRecords(capture: RawCapture, body: unknown): ParsedRecord[] {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    return [];
  }

  const summaryCandidates = findSummaryCandidates(body.data);
  const parsedRecords: ParsedRecord[] = [];

  for (const item of summaryCandidates) {
    const platformJobId = getString(item, ['positionNumber', 'number']);

    if (!platformJobId) {
      continue;
    }

    const payload: JobSummary = {
      platform: PLATFORM.ZHILIAN,
      platformJobId,
      companyId: getString(item, ['companyNumber']),
      title: getString(item, ['positionName', 'name', 'jobName']),
      company: getString(item, ['companyName']),
      salary: getString(item, ['salary60', 'salary']),
      city: getString(item, ['positionWorkCity', 'workCity', 'cityName']),
      district: getString(item, ['positionCityDistrict', 'cityDistrict', 'districtName']),
      education: getString(item, ['education']),
      experience: getString(item, ['positionWorkingExp', 'workingExp']),
      employmentType: getString(item, ['workType', 'emplType']),
      welfare: normalizeWelfareLabel(item.welfareLabel),
      publishTime: getString(item, ['positionPublishTime', 'publishTime']),
      url: getString(item, ['positionUrl', 'url', 'emailListPc'])
    };

    parsedRecords.push({
      id: createParsedRecordId(capture.id, 'job_summary', platformJobId),
      platform: PLATFORM.ZHILIAN,
      platformJobId,
      type: 'job_summary',
      rawCaptureId: capture.id,
      parsedAt: new Date().toISOString(),
      payload
    });
  }

  return parsedRecords;
}

function parseDetailRecord(capture: RawCapture, body: unknown): ParsedRecord[] {
  if (!isPlainObject(body) || !isPlainObject(body.data)) {
    return [];
  }

  const detail = isPlainObject(body.data.detailedPosition) ? body.data.detailedPosition : null;
  const company = isPlainObject(body.data.detailedCompany) ? body.data.detailedCompany : null;

  if (!detail) {
    return [];
  }

  const platformJobId = getString(detail, ['positionNumber', 'number']);

  if (!platformJobId) {
    return [];
  }

  const payload: JobDetail = {
    platform: PLATFORM.ZHILIAN,
    platformJobId,
    companyId: getString(detail, ['companyNumber']) || getString(company ?? {}, ['companyNumber']),
    companySize: getString(company ?? {}, ['companySize']),
    industry: getString(company ?? {}, ['industryNameLevel', 'industryLevel']),
    title: getString(detail, ['positionName', 'name']),
    company: getString(detail, ['companyName']) || getString(company ?? {}, ['companyName']),
    salary: getString(detail, ['salary60']),
    city: getString(detail, ['positionWorkCity', 'workCity']),
    district: getString(detail, ['positionCityDistrict', 'cityDistrict']),
    education: getString(detail, ['education']),
    experience: getString(detail, ['positionWorkingExp', 'workingExp']),
    employmentType: getString(detail, ['workType', 'emplType']),
    jobType: getString(detail, ['jobTypeLevelName']),
    recruitNumber: getNumber(detail, ['recruitNumber']),
    latitude: getString(detail, ['latitude']),
    longitude: getString(detail, ['longitude']),
    description: getString(detail, ['jobDescPC', 'jobDesc']),
    skills: normalizeSkillLabel(detail.skillLabel),
    welfare: normalizeWelfareLabel(detail.welfareLabel),
    publishTime: getString(detail, ['positionPublishTime', 'publishTime']),
    url: getString(detail, ['positionUrl', 'emailListPc'])
  };

  return [
    {
      id: createParsedRecordId(capture.id, 'job_detail', platformJobId),
      platform: PLATFORM.ZHILIAN,
      platformJobId,
      type: 'job_detail',
      rawCaptureId: capture.id,
      parsedAt: new Date().toISOString(),
      payload
    }
  ];
}

export function parseZhilianCapture(capture: RawCapture): ParsedRecord[] {
  const parsedBody = parseJsonBody(capture.responseBody);
  const captureKind = detectZhilianCaptureKind(capture.url, parsedBody);

  if (!captureKind) {
    return [];
  }

  if (captureKind === 'job_list') {
    return parseSummaryRecords(capture, parsedBody);
  }

  return parseDetailRecord(capture, parsedBody);
}
