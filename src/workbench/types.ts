import type {
  AiSettings,
  CandidateProfile,
  CandidateProfileDraft,
  Job,
  JobAnalysis,
  ResumeDocument,
  ResumeDraft,
  RuntimeStats,
  AnalysisRuntimeStats,
  CaptureDebugState
} from '../shared/models/job';

export type WorkbenchPage = 'capture' | 'analysis' | 'resume' | 'profile' | 'api' | 'support' | 'help' | 'updates';

export interface WorkbenchRuntimeState {
  captureEnabled: boolean;
  autoHoverEnabled: boolean;
  stats: RuntimeStats;
  debug: CaptureDebugState;
  analysis: AnalysisRuntimeStats;
}

export interface WorkbenchData {
  state: WorkbenchRuntimeState;
  jobs: Job[];
  analyses: Record<string, JobAnalysis | undefined>;
  profile: CandidateProfile;
  settings: AiSettings;
  appliedJobIds: string[];
  resumeDrafts: Record<string, ResumeDraft | undefined>;
  resumeDocuments: Record<string, ResumeDocument | undefined>;
}

export type ProfileDraft = CandidateProfileDraft;
