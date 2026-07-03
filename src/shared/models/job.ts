export interface Job {
  id: string;
  platform: string;
  platformJobId: string;
  companyId?: string;
  title: string;
  company: string;
  companySize?: string;
  industry?: string;
  salary: string;
  city: string;
  district: string;
  education: string;
  experience: string;
  employmentType?: string;
  jobType?: string;
  recruitNumber?: number;
  latitude?: string;
  longitude?: string;
  skills: string[];
  description: string;
  welfare: string[];
  publishTime: string;
  url: string;
  detailCaptured: boolean;
  firstCapturedAt: string;
  lastUpdatedAt: string;
  rawSummaryId?: string;
  rawDetailId?: string;
}

export interface RawCapture {
  id: string;
  platform: string;
  url: string;
  method: string;
  responseType: string;
  responseBody: unknown;
  capturedAt: string;
  source: 'fetch' | 'xhr';
}

export type ParsedRecordType = 'job_summary' | 'job_detail';

export type CaptureKind = 'job_list' | 'job_detail';

export interface ObservedCapture {
  url: string;
  method: string;
  responseType: string;
  responseBody: unknown;
  source: 'fetch' | 'xhr';
}

export interface JobSummary {
  platform: string;
  platformJobId: string;
  companyId?: string;
  title: string;
  company: string;
  salary: string;
  city: string;
  district: string;
  education: string;
  experience: string;
  employmentType?: string;
  welfare: string[];
  publishTime: string;
  url: string;
}

export interface JobDetail {
  platform: string;
  platformJobId: string;
  companyId?: string;
  companySize?: string;
  industry?: string;
  title: string;
  company: string;
  salary: string;
  city: string;
  district: string;
  education: string;
  experience: string;
  employmentType?: string;
  jobType?: string;
  recruitNumber?: number;
  latitude?: string;
  longitude?: string;
  description: string;
  skills: string[];
  welfare: string[];
  publishTime: string;
  url: string;
}

export interface ParsedRecord {
  id: string;
  platform: string;
  platformJobId: string;
  type: ParsedRecordType;
  rawCaptureId: string;
  parsedAt: string;
  payload: JobSummary | JobDetail;
}

export interface RuntimeStats {
  totalJobs: number;
  detailJobs: number;
  missingDetails: number;
}

export type RemotePreference = 'remote' | 'hybrid' | 'onsite' | 'any';

export interface CandidateProfile {
  id: string;
  name?: string;
  targetRoles: string[];
  targetCities: string[];
  remotePreference: RemotePreference;
  salaryExpectation?: string;
  skills: string[];
  strengths: string[];
  avoidKeywords: string[];
  resumeSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateProfileDraft {
  name?: string;
  targetRoles: string[];
  targetCities: string[];
  remotePreference: RemotePreference;
  salaryExpectation?: string;
  skills: string[];
  strengths: string[];
  avoidKeywords: string[];
  resumeSummary: string;
}

export interface AiSettings {
  providerId: string;
  providerLabel: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type AnalysisRecommendation = 'apply' | 'consider' | 'skip';
export type AnalysisConfidence = 'low' | 'medium' | 'high';
export type SalaryFit = 'low' | 'ok' | 'good' | 'unknown';
export type LocationFit = 'match' | 'acceptable' | 'mismatch' | 'unknown';
export type AnalysisRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface JobAnalysis {
  id: string;
  jobId: string;
  profileId: string;
  scoreOverall: number;
  recommendation: AnalysisRecommendation;
  roleType: string;
  matchedSkills: string[];
  missingSkills: string[];
  hardStops: string[];
  softGaps: string[];
  strengths: string[];
  risks: string[];
  salaryFit: SalaryFit;
  locationFit: LocationFit;
  summary: string;
  nextAction: string;
  confidence: AnalysisConfidence;
  provider: string;
  model: string;
  promptVersion: string;
  analyzedAt: string;
}

export interface SkillInsightItem {
  skill: string;
  count: number;
  percentage: number;
}

export interface SkillInsight {
  id: string;
  profileId: string;
  jobCount: number;
  generatedAt: string;
  topRequiredSkills: SkillInsightItem[];
  topMissingSkills: SkillInsightItem[];
  recommendedFocus: string[];
}

export interface AnalysisRun {
  id: string;
  profileId: string;
  status: AnalysisRunStatus;
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  startedAt: string;
  finishedAt?: string;
  error?: string;
}

export interface AnalysisRuntimeStats {
  analyzedJobs: number;
  applyCount: number;
  considerCount: number;
  skipCount: number;
  providerLabel: string;
  providerConfigured: boolean;
  profileConfigured: boolean;
  latestRun: AnalysisRun | null;
  latestSkillInsight: SkillInsight | null;
}

export interface CaptureDebugState {
  observedCaptureCount: number;
  parsedRecordCount: number;
  lastObservedUrl: string;
  lastObservedSource: 'fetch' | 'xhr' | '';
  lastError: string;
  recentObservedUrls: string[];
}
