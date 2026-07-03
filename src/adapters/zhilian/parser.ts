import type { CaptureKind, JobDetail, JobSummary, ParsedRecord, RawCapture } from '../../shared/models/job';
import { createParsedRecordId, normalizeSkillLabel, normalizeWelfareLabel, PLATFORM } from '../../shared/utils/jobs';
import { isPlainObject } from '../../shared/utils/runtime';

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

export function detectZhilianCaptureKind(url: string): CaptureKind | null {
  try {
    const parsedUrl = new URL(url);

    if (parsedUrl.pathname === LIST_PATH) {
      return 'job_list';
    }

    if (parsedUrl.pathname === DETAIL_PATH) {
      return 'job_detail';
    }

    return null;
  } catch {
    return null;
  }
}

export function matchesZhilianUrl(url: string): boolean {
  return detectZhilianCaptureKind(url) !== null;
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
  const captureKind = detectZhilianCaptureKind(capture.url);

  if (!captureKind) {
    return [];
  }

  const parsedBody = parseJsonBody(capture.responseBody);

  if (captureKind === 'job_list') {
    return parseSummaryRecords(capture, parsedBody);
  }

  return parseDetailRecord(capture, parsedBody);
}
