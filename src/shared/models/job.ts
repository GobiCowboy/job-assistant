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
  source: 'fetch' | 'xhr' | 'dom';
}

export type ParsedRecordType = 'job_summary' | 'job_detail';

export type CaptureKind = 'job_list' | 'job_detail';

export interface ObservedCapture {
  url: string;
  method: string;
  responseType: string;
  responseBody: unknown;
  source: 'fetch' | 'xhr' | 'dom';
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
  profilePhotoDataUrl?: string;
  age?: string;
  phone?: string;
  email?: string;
  currentCity?: string;
  targetRoles: string[];
  targetCities: string[];
  remotePreference: RemotePreference;
  salaryExpectation?: string;
  skills: string[];
  strengths: string[];
  workExperiences: string[];
  projectExperiences: string[];
  educationExperiences: string[];
  avoidKeywords: string[];
  resumeSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateProfileDraft {
  name?: string;
  profilePhotoDataUrl?: string;
  age?: string;
  phone?: string;
  email?: string;
  currentCity?: string;
  targetRoles: string[];
  targetCities: string[];
  remotePreference: RemotePreference;
  salaryExpectation?: string;
  skills: string[];
  strengths: string[];
  workExperiences: string[];
  projectExperiences: string[];
  educationExperiences: string[];
  avoidKeywords: string[];
  resumeSummary: string;
}

export type ProfileModuleId = 'personal' | 'work' | 'projects' | 'education' | 'skills' | 'summary';

export type ProfileModuleStatus = 'pending' | 'in_progress' | 'completed';

export interface ProfileModuleProgress {
  id: ProfileModuleId;
  status: ProfileModuleStatus;
  completedFields: number;
  requiredFields: number;
}

export interface ProfileModuleDefinition {
  id: ProfileModuleId;
  label: string;
  helper: string;
  aiPolishable: boolean;
}

export type CandidateProfileModulePatch = Partial<CandidateProfileDraft>;

export interface ResumeDraftSkillGroup {
  category: string;
  items: string[];
}

export interface ResumeDraftExperience {
  title: string;
  subtitle?: string;
  bullets: string[];
}

export type ResumeDraftSectionKind = 'paragraph' | 'list' | 'experience' | 'tags';

export interface ResumeDraftSectionItem {
  title?: string;
  subtitle?: string;
  text?: string;
  bullets?: string[];
  tags?: string[];
}

export interface ResumeDraftSection {
  title: string;
  kind: ResumeDraftSectionKind;
  content?: string;
  bullets?: string[];
  tags?: string[];
  items?: ResumeDraftSectionItem[];
}

export interface ResumeDraft {
  id: string;
  profileId: string;
  bucketId: string;
  title: string;
  sections?: ResumeDraftSection[];
  summary: string;
  skillGroups: ResumeDraftSkillGroup[];
  workExperiences: ResumeDraftExperience[];
  projectExperiences: ResumeDraftExperience[];
  educationExperiences: string[];
  targetJobs: string[];
  keywords: string[];
  generatedAt: string;
  provider: string;
  model: string;
  promptVersion: string;
}

export interface RichTextMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichTextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichTextNode[];
  marks?: RichTextMark[];
  text?: string;
}

export interface ResumeDocument {
  id: string;
  bucketId: string;
  sourceDraftId: string;
  templateId: string;
  title: string;
  content: RichTextNode;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type AiSettingsMode = 'official' | 'custom';
export type AiConnectionStatus = 'untested' | 'success' | 'failed';

export interface AiProviderProfile {
  providerId: string;
  providerLabel: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  connectionStatus?: AiConnectionStatus;
  lastTestedAt?: string;
  lastTestError?: string;
}

export interface OfficialAiProfile extends AiProviderProfile {
  accountId?: string;
  keyPrefix?: string;
  remainingCredits?: number;
  creditsUpdatedAt?: string;
}

export interface AiSettings extends AiProviderProfile {
  activeMode?: AiSettingsMode;
  officialProfile?: OfficialAiProfile;
  customProfile?: AiProviderProfile;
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
  lastObservedSource: 'fetch' | 'xhr' | 'dom' | '';
  lastError: string;
  recentObservedUrls: string[];
}
