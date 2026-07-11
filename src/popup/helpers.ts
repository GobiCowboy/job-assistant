import type { CandidateProfile, CandidateProfileDraft, Job, JobAnalysis } from '../shared/models/job';
import type { AnalysisBucket } from './state';

export function simplifyObservedUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const number = parsed.searchParams.get('number');

    return number ? `${parsed.pathname} · ${number}` : parsed.pathname;
  } catch {
    return url;
  }
}

export function joinLines(values: string[]): string {
  return values.join('\n');
}

export function splitLines(value: FormDataEntryValue | null): string[] {
  return String(value || '')
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildExportFilename(extension: 'json' | 'csv'): string {
  const timestamp = new Date().toISOString().replaceAll(':', '-');
  return `job-collector-${timestamp}.${extension}`;
}

export function buildAnalysisExportFilename(): string {
  const timestamp = new Date().toISOString().replaceAll(':', '-');
  return `job-analysis-${timestamp}.json`;
}

export function createEmptyProfile(): CandidateProfileDraft {
  return {
    age: '',
    phone: '',
    email: '',
    currentCity: '',
    targetRoles: [],
    targetCities: [],
    remotePreference: 'any',
    skills: [],
    strengths: [],
    workExperiences: [],
    projectExperiences: [],
    educationExperiences: [],
    avoidKeywords: [],
    resumeSummary: ''
  };
}

export function renderRemoteOptions(current: CandidateProfile['remotePreference']): string {
  const options: Array<[CandidateProfile['remotePreference'], string]> = [
    ['any', '都可以'],
    ['remote', '远程优先'],
    ['hybrid', '混合办公'],
    ['onsite', '到岗办公']
  ];

  return options
    .map(([value, label]) => `<option value="${value}" ${current === value ? 'selected' : ''}>${label}</option>`)
    .join('');
}

export function normalizeRemotePreference(
  value: FormDataEntryValue | null
): CandidateProfile['remotePreference'] {
  return value === 'remote' || value === 'hybrid' || value === 'onsite' || value === 'any'
    ? value
    : 'any';
}

export function formatRecommendation(value: JobAnalysis['recommendation']): string {
  if (value === 'apply') {
    return '推荐投递';
  }

  if (value === 'skip') {
    return '建议跳过';
  }

  return '可考虑';
}

export function formatConfidence(value: JobAnalysis['confidence']): string {
  if (value === 'high') {
    return '高把握';
  }

  if (value === 'low') {
    return '低把握';
  }

  return '中等把握';
}

export function filterJobsByBucket(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  bucket: AnalysisBucket
): Job[] {
  return jobs.filter((job) => {
    const analysis = analyses[job.id];

    if (bucket === 'pending') {
      return !analysis;
    }

    return analysis?.recommendation === bucket;
  });
}

export function syncSelectionState(
  jobs: Job[],
  selectedJobIds: string[],
  expandedJobIds: string[]
): {
  selectedJobIds: string[];
  expandedJobIds: string[];
} {
  const jobIds = new Set(jobs.map((job) => job.id));

  return {
    selectedJobIds: selectedJobIds.filter((id) => jobIds.has(id)),
    expandedJobIds: expandedJobIds.filter((id) => jobIds.has(id))
  };
}

export function sortJobsForAnalysis(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>
): Job[] {
  const recommendationRank = {
    apply: 0,
    consider: 1,
    skip: 3
  } as const;

  return [...jobs].sort((left, right) => {
    const leftAnalysis = analyses[left.id];
    const rightAnalysis = analyses[right.id];
    const leftRank = leftAnalysis ? recommendationRank[leftAnalysis.recommendation] : 2;
    const rightRank = rightAnalysis ? recommendationRank[rightAnalysis.recommendation] : 2;

    if (leftRank !== rightRank) {
      return leftRank - rightRank;
    }

    if (leftAnalysis && rightAnalysis && leftAnalysis.scoreOverall !== rightAnalysis.scoreOverall) {
      return rightAnalysis.scoreOverall - leftAnalysis.scoreOverall;
    }

    return right.lastUpdatedAt.localeCompare(left.lastUpdatedAt);
  });
}

export function escapeAttribute(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
