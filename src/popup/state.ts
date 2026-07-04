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
  profileAssistText: string;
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
  profileAssistText: ''
};
