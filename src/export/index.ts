import type { Job } from '../shared/models/job';

export function exportJobsAsJson(jobs: Job[]): string {
  return JSON.stringify(jobs, null, 2);
}

function escapeCsvValue(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replaceAll('"', '""')}"`;
  }

  return value;
}

function stringifyCsvValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.join(' | ');
  }

  if (value === null || value === undefined) {
    return '';
  }

  return String(value);
}

export function exportJobsAsCsv(jobs: Job[]): string {
  const columns: Array<keyof Job> = [
    'id',
    'platform',
    'platformJobId',
    'companyId',
    'title',
    'company',
    'companySize',
    'industry',
    'salary',
    'city',
    'district',
    'education',
    'experience',
    'employmentType',
    'jobType',
    'recruitNumber',
    'latitude',
    'longitude',
    'skills',
    'description',
    'welfare',
    'publishTime',
    'url',
    'detailCaptured',
    'firstCapturedAt',
    'lastUpdatedAt',
    'rawSummaryId',
    'rawDetailId'
  ];

  const header = columns.join(',');
  const rows = jobs.map((job) =>
    columns
      .map((column) => escapeCsvValue(stringifyCsvValue(job[column])))
      .join(',')
  );

  return [header, ...rows].join('\n');
}
