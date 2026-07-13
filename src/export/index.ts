import type { Job, JobAnalysis } from '../shared/models/job';

export const EMPLOYEE_JOB_EXPORT_SCHEMA_VERSION = 1;
export const EMPLOYEE_JOB_EXPORT_SOURCE = 'employee-extension';
export const EMPLOYEE_JOB_EXPORT_TYPE = 'jobs';

export interface EmployeeJobsExportPayload {
  schemaVersion: typeof EMPLOYEE_JOB_EXPORT_SCHEMA_VERSION;
  source: typeof EMPLOYEE_JOB_EXPORT_SOURCE;
  exportType: typeof EMPLOYEE_JOB_EXPORT_TYPE;
  exportedAt: string;
  jobs: Array<Job & { analysis: JobAnalysis | null }>;
}

export function exportJobsAsJson(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined> = {}
): string {
  const payload: EmployeeJobsExportPayload = {
    schemaVersion: EMPLOYEE_JOB_EXPORT_SCHEMA_VERSION,
    source: EMPLOYEE_JOB_EXPORT_SOURCE,
    exportType: EMPLOYEE_JOB_EXPORT_TYPE,
    exportedAt: new Date().toISOString(),
    jobs: jobs.map((job) => ({
      ...job,
      analysis: analyses[job.id] ?? null
    }))
  };

  return JSON.stringify(payload, null, 2);
}

type AnalysisExportBucket = 'focus' | 'consider' | 'skip' | 'pending';

const analysisExportLabels: Record<AnalysisExportBucket, string> = {
  focus: '重点关注',
  consider: '可以考虑',
  skip: '跳过',
  pending: '未分析'
};

function toAnalysisExportBucket(analysis?: JobAnalysis): AnalysisExportBucket {
  if (!analysis) {
    return 'pending';
  }

  if (analysis.recommendation === 'apply') {
    return 'focus';
  }

  return analysis.recommendation;
}

function toAnalysisExportItem(job: Job, analysis?: JobAnalysis): Record<string, unknown> {
  return {
    jobId: job.id,
    title: job.title,
    company: job.company,
    salary: job.salary,
    location: [job.city, job.district].filter(Boolean).join(' · '),
    education: job.education,
    experience: job.experience,
    skills: job.skills,
    url: job.url,
    analysis: analysis
      ? {
          scoreOverall: analysis.scoreOverall,
          recommendation: analysis.recommendation,
          recommendationLabel: analysisExportLabels[toAnalysisExportBucket(analysis)],
          roleType: analysis.roleType,
          summary: analysis.summary,
          nextAction: analysis.nextAction,
          confidence: analysis.confidence,
          salaryFit: analysis.salaryFit,
          locationFit: analysis.locationFit,
          matchedSkills: analysis.matchedSkills,
          missingSkills: analysis.missingSkills,
          strengths: analysis.strengths,
          risks: analysis.risks,
          hardStops: analysis.hardStops,
          softGaps: analysis.softGaps,
          analyzedAt: analysis.analyzedAt
        }
      : null
  };
}

export function exportAnalysisResultsAsJson(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined> = {}
): string {
  const grouped: Record<AnalysisExportBucket, Array<Record<string, unknown>>> = {
    focus: [],
    consider: [],
    skip: [],
    pending: []
  };

  for (const job of jobs) {
    const analysis = analyses[job.id];
    grouped[toAnalysisExportBucket(analysis)].push(toAnalysisExportItem(job, analysis));
  }

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      total: jobs.length,
      labels: analysisExportLabels,
      counts: {
        focus: grouped.focus.length,
        consider: grouped.consider.length,
        skip: grouped.skip.length,
        pending: grouped.pending.length
      },
      focus: grouped.focus,
      consider: grouped.consider,
      skip: grouped.skip,
      pending: grouped.pending
    },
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
