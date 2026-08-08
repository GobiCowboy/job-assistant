import type {
  AnalysisRun,
  AnalysisRuntimeStats,
  AiSettings,
  AiSettingsMode,
  CandidateProfile,
  CandidateProfileDraft,
  CandidateProfileModulePatch,
  CaptureDebugState,
  Job,
  JobAnalysis,
  ObservedCapture,
  ProfileModuleId,
  ResumeDraft,
  RuntimeStats
} from '../models/job';
import type { AnonymousDeviceSignal, OfficialTrialStatus } from '../services/anonymous-trial';

export const MESSAGE_TYPE = {
  PING: 'ping',
  GET_RUNTIME_STATE: 'get_runtime_state',
  GET_JOBS: 'get_jobs',
  GET_CANDIDATE_PROFILE: 'get_candidate_profile',
  GET_AI_SETTINGS: 'get_ai_settings',
  SAVE_CANDIDATE_PROFILE: 'save_candidate_profile',
  SAVE_AI_SETTINGS: 'save_ai_settings',
  TEST_AI_CONNECTION: 'test_ai_connection',
  REFRESH_OFFICIAL_WALLET: 'refresh_official_wallet',
  ENSURE_OFFICIAL_TRIAL: 'ensure_official_trial',
  ENHANCE_CANDIDATE_PROFILE: 'enhance_candidate_profile',
  ENHANCE_PROFILE_MODULE: 'enhance_profile_module',
  ANALYZE_JOB: 'analyze_job',
  ANALYZE_JOBS: 'analyze_jobs',
  ANALYZE_UNANALYZED_JOBS: 'analyze_unanalyzed_jobs',
  SAVE_JOB_ANALYSIS: 'save_job_analysis',
  GENERATE_RESUME_DRAFT: 'generate_resume_draft',
  CLEAR_JOB_ANALYSES: 'clear_job_analyses',
  CLEAR_ALL_DATA: 'clear_all_data',
  RAW_CAPTURE_OBSERVED: 'raw_capture_observed'
} as const;

export interface PingRequest {
  type: typeof MESSAGE_TYPE.PING;
}

export interface RuntimeStateRequest {
  type: typeof MESSAGE_TYPE.GET_RUNTIME_STATE;
}

export interface JobsRequest {
  type: typeof MESSAGE_TYPE.GET_JOBS;
}

export interface CandidateProfileRequest {
  type: typeof MESSAGE_TYPE.GET_CANDIDATE_PROFILE;
}

export interface AiSettingsRequest {
  type: typeof MESSAGE_TYPE.GET_AI_SETTINGS;
}

export interface SaveCandidateProfileRequest {
  type: typeof MESSAGE_TYPE.SAVE_CANDIDATE_PROFILE;
  profile: CandidateProfileDraft;
}

export interface SaveAiSettingsRequest {
  type: typeof MESSAGE_TYPE.SAVE_AI_SETTINGS;
  settings: AiSettings;
}

export interface TestAiConnectionRequest {
  type: typeof MESSAGE_TYPE.TEST_AI_CONNECTION;
  settings: AiSettings;
  mode: AiSettingsMode;
}

export interface RefreshOfficialWalletRequest {
  type: typeof MESSAGE_TYPE.REFRESH_OFFICIAL_WALLET;
  settings: AiSettings;
}

export interface EnsureOfficialTrialRequest {
  type: typeof MESSAGE_TYPE.ENSURE_OFFICIAL_TRIAL;
  device: AnonymousDeviceSignal;
}

export interface EnhanceCandidateProfileRequest {
  type: typeof MESSAGE_TYPE.ENHANCE_CANDIDATE_PROFILE;
  text: string;
}

export interface EnhanceProfileModuleRequest {
  type: typeof MESSAGE_TYPE.ENHANCE_PROFILE_MODULE;
  moduleId: ProfileModuleId;
  text: string;
}

export interface AnalyzeJobRequest {
  type: typeof MESSAGE_TYPE.ANALYZE_JOB;
  jobId: string;
}

export interface AnalyzeJobsRequest {
  type: typeof MESSAGE_TYPE.ANALYZE_JOBS;
  jobIds: string[];
}

export interface SaveJobAnalysisRequest {
  type: typeof MESSAGE_TYPE.SAVE_JOB_ANALYSIS;
  analysis: JobAnalysis;
}

export interface AnalyzeUnanalyzedJobsRequest {
  type: typeof MESSAGE_TYPE.ANALYZE_UNANALYZED_JOBS;
}

export interface GenerateResumeDraftRequest {
  type: typeof MESSAGE_TYPE.GENERATE_RESUME_DRAFT;
  bucketId: string;
  templateId?: string;
}

export interface ClearJobAnalysesRequest {
  type: typeof MESSAGE_TYPE.CLEAR_JOB_ANALYSES;
  jobIds: string[];
}

export interface ClearAllDataRequest {
  type: typeof MESSAGE_TYPE.CLEAR_ALL_DATA;
}

export interface RawCaptureObservedRequest {
  type: typeof MESSAGE_TYPE.RAW_CAPTURE_OBSERVED;
  payload: ObservedCapture;
}

export type RuntimeRequest =
  | PingRequest
  | RuntimeStateRequest
  | JobsRequest
  | CandidateProfileRequest
  | AiSettingsRequest
  | SaveCandidateProfileRequest
  | SaveAiSettingsRequest
  | TestAiConnectionRequest
  | RefreshOfficialWalletRequest
  | EnsureOfficialTrialRequest
  | EnhanceCandidateProfileRequest
  | EnhanceProfileModuleRequest
  | AnalyzeJobRequest
  | AnalyzeJobsRequest
  | SaveJobAnalysisRequest
  | AnalyzeUnanalyzedJobsRequest
  | GenerateResumeDraftRequest
  | ClearJobAnalysesRequest
  | ClearAllDataRequest
  | RawCaptureObservedRequest;

export interface PingResponse {
  ok: true;
  source: 'background';
}

export interface RuntimeStateResponse {
  ok: true;
  captureEnabled: boolean;
  autoHoverEnabled: boolean;
  stats: RuntimeStats;
  debug: CaptureDebugState;
  analysis: AnalysisRuntimeStats;
}

export interface JobsResponse {
  ok: true;
  jobs: Job[];
  analyses: Record<string, JobAnalysis | undefined>;
}

export interface CandidateProfileResponse {
  ok: true;
  profile: CandidateProfile | null;
}

export interface AiSettingsResponse {
  ok: true;
  settings: AiSettings;
}

export interface SaveCandidateProfileResponse {
  ok: true;
  profile: CandidateProfile;
}

export interface SaveAiSettingsResponse {
  ok: true;
  settings: AiSettings;
}

export interface TestAiConnectionResponse {
  ok: true;
  providerLabel: string;
  model: string;
  settings: AiSettings;
}

export interface EnsureOfficialTrialResponse {
  ok: true;
  claimed: boolean;
  trialStatus: OfficialTrialStatus;
  settings: AiSettings;
}

export interface RuntimeErrorResponse {
  ok: false;
  error: string;
}

export interface EnhanceCandidateProfileResponse {
  ok: true;
  profileDraft: CandidateProfileDraft;
}

export interface EnhanceProfileModuleResponse {
  ok: true;
  moduleId: ProfileModuleId;
  patch: CandidateProfileModulePatch;
}

export interface AnalyzeJobResponse {
  ok: true;
  analysis: JobAnalysis;
}

export interface SaveJobAnalysisResponse {
  ok: true;
  analysis: JobAnalysis;
}

export interface AnalyzeJobsResponse {
  ok: true;
  run: AnalysisRun;
}

export interface AnalyzeUnanalyzedJobsResponse {
  ok: true;
  run: AnalysisRun;
}

export interface GenerateResumeDraftResponse {
  ok: true;
  draft: ResumeDraft;
}

export interface ClearJobAnalysesResponse {
  ok: true;
  clearedJobIds: string[];
}

export interface CaptureObservedResponse {
  ok: true;
  accepted: boolean;
}

export interface ClearAllDataResponse {
  ok: true;
  cleared: true;
}

export type RuntimeResponse =
  | PingResponse
  | RuntimeStateResponse
  | JobsResponse
  | CandidateProfileResponse
  | AiSettingsResponse
  | SaveCandidateProfileResponse
  | SaveAiSettingsResponse
  | TestAiConnectionResponse
  | EnsureOfficialTrialResponse
  | EnhanceCandidateProfileResponse
  | EnhanceProfileModuleResponse
  | AnalyzeJobResponse
  | SaveJobAnalysisResponse
  | AnalyzeJobsResponse
  | AnalyzeUnanalyzedJobsResponse
  | GenerateResumeDraftResponse
  | ClearJobAnalysesResponse
  | CaptureObservedResponse
  | ClearAllDataResponse
  | RuntimeErrorResponse;
