export type PopupTab = 'capture' | 'analysis' | 'settings';

export interface PopupUiState {
  activeTab: PopupTab;
  savingProfile: boolean;
  savingAiSettings: boolean;
  enhancingProfile: boolean;
  analyzingAll: boolean;
  analyzingSelected: boolean;
  analyzingJobId: string;
  error: string;
  expandedJobIds: string[];
  selectedJobIds: string[];
  profileAssistText: string;
}

export const uiState: PopupUiState = {
  activeTab: 'capture',
  savingProfile: false,
  savingAiSettings: false,
  enhancingProfile: false,
  analyzingAll: false,
  analyzingSelected: false,
  analyzingJobId: '',
  error: '',
  expandedJobIds: [],
  selectedJobIds: [],
  profileAssistText: ''
};
