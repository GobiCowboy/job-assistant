import type { Job, JobDetail, JobSummary, ParsedRecord } from '../shared/models/job';
import { createJobId, isJobSummary } from '../shared/utils/jobs';
import { looksLikeCorruptedSalary } from '../shared/utils/salary';

/**
 * 详情里不读薪资（被字符水印遮罩）。如果 payload 真的给了脏值（防御性兜底），
 * 就回退到列表里第一次抓到的那条干净值。
 */
function pickSalary(payloadSalary: string, fallbackSalary: string): string {
  if (looksLikeCorruptedSalary(payloadSalary)) {
    return fallbackSalary;
  }
  return payloadSalary || fallbackSalary;
}

function baseJobFromSummary(payload: JobSummary, rawCaptureId: string, parsedAt: string): Job {
  return {
    id: createJobId(payload.platform, payload.platformJobId),
    platform: payload.platform,
    platformJobId: payload.platformJobId,
    companyId: payload.companyId,
    title: payload.title,
    company: payload.company,
    salary: payload.salary,
    city: payload.city,
    district: payload.district,
    education: payload.education,
    experience: payload.experience,
    employmentType: payload.employmentType,
    skills: [],
    description: '',
    welfare: payload.welfare,
    publishTime: payload.publishTime,
    url: payload.url,
    detailCaptured: false,
    firstCapturedAt: parsedAt,
    lastUpdatedAt: parsedAt,
    rawSummaryId: rawCaptureId
  };
}

function mergeSummary(existingJob: Job, payload: JobSummary, rawCaptureId: string, parsedAt: string): Job {
  return {
    ...existingJob,
    companyId: existingJob.companyId || payload.companyId,
    title: existingJob.title || payload.title,
    company: existingJob.company || payload.company,
    salary: existingJob.salary || payload.salary,
    city: existingJob.city || payload.city,
    district: existingJob.district || payload.district,
    education: existingJob.education || payload.education,
    experience: existingJob.experience || payload.experience,
    employmentType: existingJob.employmentType || payload.employmentType,
    welfare: existingJob.welfare.length > 0 ? existingJob.welfare : payload.welfare,
    publishTime: existingJob.publishTime || payload.publishTime,
    url: existingJob.url || payload.url,
    lastUpdatedAt: parsedAt,
    rawSummaryId: rawCaptureId
  };
}

function mergeDetail(existingJob: Job | null, payload: JobDetail, rawCaptureId: string, parsedAt: string): Job {
  const baseJob: Job =
    existingJob ??
    {
      id: createJobId(payload.platform, payload.platformJobId),
      platform: payload.platform,
      platformJobId: payload.platformJobId,
      title: payload.title,
      company: payload.company,
      salary: payload.salary,
      city: payload.city,
      district: payload.district,
      education: payload.education,
      experience: payload.experience,
      skills: [],
      description: '',
      welfare: [],
      publishTime: payload.publishTime,
      url: payload.url,
      detailCaptured: false,
      firstCapturedAt: parsedAt,
      lastUpdatedAt: parsedAt
    };

  return {
    ...baseJob,
    companyId: payload.companyId || baseJob.companyId,
    companySize: payload.companySize || baseJob.companySize,
    industry: payload.industry || baseJob.industry,
    title: payload.title || baseJob.title,
    company: payload.company || baseJob.company,
    salary: pickSalary(payload.salary, baseJob.salary),
    city: payload.city || baseJob.city,
    district: payload.district || baseJob.district,
    education: payload.education || baseJob.education,
    experience: payload.experience || baseJob.experience,
    employmentType: payload.employmentType || baseJob.employmentType,
    jobType: payload.jobType || baseJob.jobType,
    recruitNumber: payload.recruitNumber ?? baseJob.recruitNumber,
    latitude: payload.latitude || baseJob.latitude,
    longitude: payload.longitude || baseJob.longitude,
    skills: payload.skills.length > 0 ? payload.skills : baseJob.skills,
    description: payload.description || baseJob.description,
    welfare: payload.welfare.length > 0 ? payload.welfare : baseJob.welfare,
    publishTime: payload.publishTime || baseJob.publishTime,
    url: payload.url || baseJob.url,
    detailCaptured: true,
    lastUpdatedAt: parsedAt,
    rawDetailId: rawCaptureId
  };
}

export function mergeParsedRecord(existingJob: Job | null, record: ParsedRecord): Job | null {
  const payload = record.payload;

  if (isJobSummary(payload)) {
    if (!existingJob) {
      return baseJobFromSummary(payload, record.rawCaptureId, record.parsedAt);
    }

    return mergeSummary(existingJob, payload, record.rawCaptureId, record.parsedAt);
  }

  return mergeDetail(existingJob, payload, record.rawCaptureId, record.parsedAt);
}
