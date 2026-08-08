import type { CaptureKind, JobDetail, JobSummary, ParsedRecord, RawCapture } from '../../shared/models/job';
import { createParsedRecordId, PLATFORM } from '../../shared/utils/jobs';
import { isPlainObject } from '../../shared/utils/runtime';

const BOSS_HOST_SUFFIX = 'zhipin.com';
const BOSS_API_PREFIX = '/wapi/zpgeek/';
const LIST_PATH = /\/wapi\/zpgeek\/(?:search\/|history\/)?joblist\.json$/i;
const DETAIL_PATH = /\/wapi\/zpgeek\/job\/(?:card|detail)\.json$/i;
const DETAIL_PAGE_PATH = /\/job_detail\/([^/?#]+)\.html$/i;

export const BOSS_PLATFORM = PLATFORM.BOSS;

function parseJsonBody(responseBody: unknown): unknown {
  if (typeof responseBody !== 'string') return responseBody;
  try {
    return JSON.parse(responseBody);
  } catch {
    return null;
  }
}

function getString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
}

function getNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  const value = getString(record, keys);
  const number = Number(value);
  return value && Number.isFinite(number) ? number : undefined;
}

function getJobId(record: Record<string, unknown>): string {
  return getString(record, ['encryptJobId', 'jobId', 'jobid', 'platformJobId']);
}

function hasJobIdentity(record: Record<string, unknown>): boolean {
  return Boolean(getJobId(record) && getString(record, ['jobName', 'positionName', 'name']));
}

function hasJobTitle(record: Record<string, unknown>): boolean {
  return Boolean(getString(record, ['jobName', 'positionName', 'name', 'title']));
}

function findJobList(data: unknown): Record<string, unknown>[] {
  if (!isPlainObject(data)) return [];
  const containers = [data, ...Object.values(data).filter(isPlainObject)];
  for (const container of containers) {
    for (const key of ['jobList', 'jobs', 'list', 'items']) {
      const value = container[key];
      if (!Array.isArray(value)) continue;
      const jobs = value.filter((item): item is Record<string, unknown> => isPlainObject(item) && hasJobIdentity(item));
      if (jobs.length) return jobs;
    }
  }
  return [];
}

function findJobDetail(data: unknown): Record<string, unknown> | null {
  if (!isPlainObject(data)) return null;
  const candidates = [
    data.zpData,
    isPlainObject(data.zpData) ? data.zpData.jobCard : undefined,
    isPlainObject(data.zpData) ? data.zpData.jobInfo : undefined,
    data.data,
    isPlainObject(data.data) ? data.data.jobCard : undefined,
    isPlainObject(data.data) ? data.data.jobInfo : undefined,
    data.jobCard,
    data.jobInfo,
    data.job
  ];
  return candidates.find((item): item is Record<string, unknown> => isPlainObject(item) && hasJobTitle(item)) ?? null;
}

function isBossApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === BOSS_HOST_SUFFIX || parsed.hostname.endsWith(`.${BOSS_HOST_SUFFIX}`)
      ? parsed.pathname.startsWith(BOSS_API_PREFIX)
      : false;
  } catch {
    return false;
  }
}

function isBossDetailPageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === BOSS_HOST_SUFFIX || parsed.hostname.endsWith(`.${BOSS_HOST_SUFFIX}`)
      ? DETAIL_PAGE_PATH.test(parsed.pathname)
      : false;
  } catch {
    return false;
  }
}

function getBossDetailPageId(url: string): string {
  try {
    const match = new URL(url).pathname.match(DETAIL_PAGE_PATH);
    return match?.[1] ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export function detectBossCaptureKind(url: string, responseBody?: unknown): CaptureKind | null {
  if (!isBossApiUrl(url) && !isBossDetailPageUrl(url)) return null;
  if (isBossApiUrl(url)) {
    const path = new URL(url).pathname;
    if (LIST_PATH.test(path)) return 'job_list';
    if (DETAIL_PATH.test(path)) return 'job_detail';
  }
  const body = parseJsonBody(responseBody);
  if (findJobDetail(body)) return 'job_detail';
  return findJobList(body).length ? 'job_list' : null;
}

export function matchesBossUrl(url: string, responseBody?: unknown): boolean {
  if (isBossDetailPageUrl(url)) return true;
  if (!isBossApiUrl(url)) return false;
  const path = new URL(url).pathname;
  return LIST_PATH.test(path) || DETAIL_PATH.test(path) || detectBossCaptureKind(url, responseBody) !== null;
}

function normalizeLabels(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === 'string') return item.trim();
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      return getString(record, ['name', 'value', 'label', 'text']);
    }
    return '';
  }).filter(Boolean);
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, '\n').replace(/&nbsp;/gi, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function buildJobUrl(platformJobId: string): string {
  return `https://www.zhipin.com/job_detail/${encodeURIComponent(platformJobId)}.html`;
}

function toJobSummary(item: Record<string, unknown>): JobSummary {
  const platformJobId = getJobId(item);
  return {
    platform: BOSS_PLATFORM,
    platformJobId,
    companyId: getString(item, ['encryptBrandId', 'brandId', 'companyId']),
    title: getString(item, ['jobName', 'positionName', 'name']),
    company: getString(item, ['brandName', 'companyName']),
    // 列表里的薪资原样保留：Boss 列表 API 偶发的字符水印 / 空白都会经 UI 层渲染兜底
    salary: getString(item, ['salaryDesc', 'salary', 'salaryName']),
    city: getString(item, ['cityName', 'city']),
    district: getString(item, ['areaDistrict', 'district']),
    education: getString(item, ['jobDegree', 'degreeName', 'education']),
    experience: getString(item, ['jobExperience', 'experienceName', 'experience']),
    employmentType: getString(item, ['jobType', 'jobTypeName', 'employmentType']),
    welfare: normalizeLabels(item.welfareList ?? item.welfare ?? item.benefitList),
    publishTime: getString(item, ['lastModifyTime', 'updateTime', 'publishTime', 'jobPublishTime']),
    url: getString(item, ['jobUrl', 'url', 'link']) || buildJobUrl(platformJobId)
  };
}

function toJobDetail(item: Record<string, unknown>): JobDetail {
  // 详情 payload 的薪资字段永远保持空字符串，由 merge 层用列表里第一次抓到的 salary 兜底
  const summary = toJobSummary(item);
  const { salary: _ignoredSalary, ...summaryWithoutSalary } = summary;
  return {
    ...summaryWithoutSalary,
    salary: '',
    companySize: getString(item, ['brandScaleName', 'companyScaleName', 'companySize']),
    industry: getString(item, ['brandIndustry', 'industryName', 'industry']),
    jobType: getString(item, ['jobCategory', 'positionCategory', 'jobTypeName']),
    recruitNumber: getNumber(item, ['recruitNumber', 'headCount']),
    description: stripHtml(getString(item, ['postDescription', 'jobDescription', 'description', 'jobDesc', 'jobDescHtml'])),
    skills: normalizeLabels(item.skills ?? item.skillList ?? item.jobLabels),
    welfare: normalizeLabels(item.welfareList ?? item.welfare ?? item.benefitList)
  };
}

export function parseBossCapture(capture: RawCapture): ParsedRecord[] {
  const body = parseJsonBody(capture.responseBody);
  const kind = detectBossCaptureKind(capture.url, body);
  if (!kind) return [];

  if (kind === 'job_list') {
    return findJobList(body).map((item) => {
      const payload = toJobSummary(item);
      return {
        id: createParsedRecordId(capture.id, 'job_summary', payload.platformJobId),
        platform: BOSS_PLATFORM,
        platformJobId: payload.platformJobId,
        type: 'job_summary' as const,
        rawCaptureId: capture.id,
        parsedAt: new Date().toISOString(),
        payload
      };
    });
  }

  const item = findJobDetail(body);
  if (!item) return [];
  const pageJobId = getBossDetailPageId(capture.url);
  const detailItem = getJobId(item) ? item : pageJobId ? { ...item, encryptJobId: pageJobId } : null;
  if (!detailItem) return [];
  const payload = toJobDetail(detailItem);
  return [{
    id: createParsedRecordId(capture.id, 'job_detail', payload.platformJobId),
    platform: BOSS_PLATFORM,
    platformJobId: payload.platformJobId,
    type: 'job_detail',
    rawCaptureId: capture.id,
    parsedAt: new Date().toISOString(),
    payload
  }];
}
