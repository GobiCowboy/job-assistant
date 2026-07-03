import type { Job, JobAnalysis } from '../shared/models/job';

export function exportJobsAsJson(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined> = {}
): string {
  return JSON.stringify(
    jobs.map((job) => ({
      ...job,
      analysis: analyses[job.id] ?? null
    })),
    null,
    2
  );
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

export function exportJobsAsCsv(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined> = {}
): string {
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
  const analysisColumns = [
    'analysisScoreOverall',
    'analysisRecommendation',
    'analysisMatchedSkills',
    'analysisMissingSkills',
    'analysisNextAction',
    'analysisConfidence'
  ];
  const header = [...columns, ...analysisColumns].join(',');
  const rows = jobs.map((job) =>
    {
      const analysis = analyses[job.id];
      const baseValues = columns.map((column) => escapeCsvValue(stringifyCsvValue(job[column])));
      const analysisValues = [
        escapeCsvValue(stringifyCsvValue(analysis?.scoreOverall ?? '')),
        escapeCsvValue(stringifyCsvValue(analysis?.recommendation ?? '')),
        escapeCsvValue(stringifyCsvValue(analysis?.matchedSkills ?? [])),
        escapeCsvValue(stringifyCsvValue(analysis?.missingSkills ?? [])),
        escapeCsvValue(stringifyCsvValue(analysis?.nextAction ?? '')),
        escapeCsvValue(stringifyCsvValue(analysis?.confidence ?? ''))
      ];

      return [...baseValues, ...analysisValues].join(',');
    }
  );

  return [header, ...rows].join('\n');
}
