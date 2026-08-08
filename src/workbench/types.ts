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
import type { OfficialTrialStatus } from '../shared/services/anonymous-trial';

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
  trialStatus?: OfficialTrialStatus;
  appliedJobIds: string[];
  resumeDrafts: Record<string, ResumeDraft | undefined>;
  resumeDocuments: Record<string, ResumeDocument | undefined>;
}

export type ProfileDraft = CandidateProfileDraft;
