import type { ResumeDraft } from '../shared/models/job';
import type { ResumeTemplateId } from '../resume';

export type PopupTab = 'capture' | 'analysis' | 'resume' | 'settings';
export type AnalysisBucket = 'pending' | 'apply' | 'consider' | 'skip';
export type SettingsPanel = 'profile' | 'api';

export interface PopupUiState {
  activeTab: PopupTab;
  activeAnalysisBucket: AnalysisBucket;
  activeSettingsPanel: SettingsPanel;
  savingProfile: boolean;
  savingAiSettings: boolean;
  enhancingProfile: boolean;
  analyzingAll: boolean;
  analyzingSelected: boolean;
  analyzingJobId: string;
  error: string;
  notice: string;
  expandedJobIds: string[];
  selectedJobIds: string[];
  appliedJobIds: string[];
  profileAssistText: string;
  profilePhotoDataUrl: string;
  profilePhotoTouched: boolean;
  resumePlanGenerated: boolean;
  resumeDrafts: Record<string, ResumeDraft | undefined>;
  selectedResumeTemplateId: ResumeTemplateId;
  generatingResumeBucketId: string;
  expandedResumeBucketIds: string[];
  expandedResumeJobsBucketIds: string[];
}

export const uiState: PopupUiState = {
  activeTab: 'capture',
  activeAnalysisBucket: 'pending',
  activeSettingsPanel: 'profile',
  savingProfile: false,
  savingAiSettings: false,
  enhancingProfile: false,
  analyzingAll: false,
  analyzingSelected: false,
  analyzingJobId: '',
  error: '',
  notice: '',
  expandedJobIds: [],
  selectedJobIds: [],
  appliedJobIds: [],
  profileAssistText: '',
  profilePhotoDataUrl: '',
  profilePhotoTouched: false,
  resumePlanGenerated: false,
  resumeDrafts: {},
  selectedResumeTemplateId: 'local-guojin-hongfeng',
  generatingResumeBucketId: '',
  expandedResumeBucketIds: [],
  expandedResumeJobsBucketIds: []
};
