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

export interface CaptureDebugState {
  observedCaptureCount: number;
  parsedRecordCount: number;
  lastObservedUrl: string;
  lastObservedSource: 'fetch' | 'xhr' | '';
  lastError: string;
  recentObservedUrls: string[];
}
