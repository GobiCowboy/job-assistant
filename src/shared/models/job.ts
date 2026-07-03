export interface Job {
  id: string;
  platform: string;
  platformJobId: string;
  title: string;
  company: string;
  salary: string;
  city: string;
  district: string;
  education: string;
  experience: string;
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

export interface JobSummary {
  platform: string;
  platformJobId: string;
  title: string;
  company: string;
  salary: string;
  city: string;
  district: string;
  education: string;
  experience: string;
  welfare: string[];
  publishTime: string;
  url: string;
}

export interface JobDetail {
  platform: string;
  platformJobId: string;
  description: string;
  skills: string[];
  welfare: string[];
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

