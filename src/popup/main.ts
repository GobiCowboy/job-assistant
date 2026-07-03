import './styles.css';
import { createLogger } from '../logging';
import { exportJobsAsCsv, exportJobsAsJson } from '../export';
import type { AiSettings, CandidateProfile, CandidateProfileDraft, Job, JobAnalysis } from '../shared/models/job';
import { MESSAGE_TYPE, type RuntimeResponse } from '../shared/types/messages';
import { getSafeErrorMessage } from '../shared/utils/runtime';
import {
  buildExportFilename,
  escapeHtml,
  normalizeRemotePreference,
  splitLines,
  syncSelectionState
} from './helpers';
import { renderApp, type JobsPayload, type RuntimeStatePayload } from './render';
import { uiState, type PopupTab } from './state';

const logger = createLogger();

async function sendRuntimeMessage(message: Record<string, unknown>): Promise<RuntimeResponse> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response: RuntimeResponse | undefined) => {
      const runtimeError = chrome.runtime.lastError;

      if (runtimeError) {
        reject(new Error(runtimeError.message));
        return;
      }

      if (!response) {
        reject(new Error('Background returned empty response.'));
        return;
      }

      resolve(response);
    });
  });
}

async function fetchRuntimeState(): Promise<RuntimeStatePayload> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GET_RUNTIME_STATE
  });

  if (!('stats' in response)) {
    throw new Error('Background returned unexpected runtime state payload.');
  }

  return response;
}

async function fetchJobs(): Promise<JobsPayload> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GET_JOBS
  });

  if (!('jobs' in response)) {
    throw new Error('Background returned unexpected jobs payload.');
  }

  return response;
}

async function fetchCandidateProfile(): Promise<CandidateProfile | null> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GET_CANDIDATE_PROFILE
  });

  if (!('profile' in response)) {
    throw new Error('Background returned unexpected profile payload.');
  }

  return response.profile;
}

async function fetchAiSettings(): Promise<AiSettings> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GET_AI_SETTINGS
  });

  if (!('settings' in response)) {
    throw new Error('Background returned unexpected AI settings payload.');
  }

  return response.settings;
}

async function saveCandidateProfile(profile: CandidateProfileDraft): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.SAVE_CANDIDATE_PROFILE,
    profile
  });

  if (!('profile' in response)) {
    throw new Error('Background did not confirm candidate profile save.');
  }
}

async function saveAiSettings(settings: AiSettings): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.SAVE_AI_SETTINGS,
    settings
  });

  if (!('settings' in response)) {
    throw new Error('Background did not confirm AI settings save.');
  }
}

async function enhanceCandidateProfile(text: string): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.ENHANCE_CANDIDATE_PROFILE,
    text
  });

  if (!('profileDraft' in response)) {
    throw new Error('Background did not return profile enhancement result.');
  }
}

async function analyzeJob(jobId: string): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.ANALYZE_JOB,
    jobId
  });

  if (!('analysis' in response)) {
    throw new Error('Background did not return analysis payload.');
  }
}

async function analyzeJobs(jobIds: string[]): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.ANALYZE_JOBS,
    jobIds
  });

  if (!('run' in response)) {
    throw new Error('Background did not return selected analysis run payload.');
  }
}

async function analyzeUnanalyzedJobs(): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.ANALYZE_UNANALYZED_JOBS
  });

  if (!('run' in response)) {
    throw new Error('Background did not return analysis run payload.');
  }
}

async function setAutoHoverEnabled(enabled: boolean): Promise<void> {
  await chrome.storage.local.set({
    autoHoverEnabled: enabled
  });
}

async function clearAllData(): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.CLEAR_ALL_DATA
  });

  if (!('cleared' in response) || response.cleared !== true) {
    throw new Error('Background did not confirm data clearing.');
  }
}

function downloadTextFile(filename: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

async function mount(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');

  if (!app) {
    return;
  }

  try {
    const [state, jobsPayload, profile, aiSettings] = await Promise.all([
      fetchRuntimeState(),
      fetchJobs(),
      fetchCandidateProfile(),
      fetchAiSettings()
    ]);

    const jobs = jobsPayload.jobs;
    const nextSelectionState = syncSelectionState(jobs, uiState.selectedJobIds, uiState.expandedJobIds);
    uiState.selectedJobIds = nextSelectionState.selectedJobIds;
    uiState.expandedJobIds = nextSelectionState.expandedJobIds;

    app.innerHTML = renderApp(state, jobsPayload, profile, aiSettings);
    bindSharedActions(state, jobs, jobsPayload.analyses, aiSettings);
  } catch (error) {
    logger.error({
      module: 'popup',
      action: 'mount_failed',
      message: 'Failed to mount popup.',
      meta: {
        error: getSafeErrorMessage(error)
      }
    });

    app.innerHTML = `
      <div class="shell">
        <section class="panel">
          <h1 class="title">Job Collector</h1>
          <p class="subtitle">启动失败：${escapeHtml(getSafeErrorMessage(error))}</p>
        </section>
      </div>
    `;
  }
}

function bindSharedActions(
  state: RuntimeStatePayload,
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  aiSettings: AiSettings
): void {
  document.querySelectorAll<HTMLButtonElement>('.tab-button').forEach((button) => {
    button.addEventListener('click', () => {
      const nextTab = button.dataset.tab as PopupTab | undefined;
      if (!nextTab) {
        return;
      }
      uiState.activeTab = nextTab;
      void mount();
    });
  });

  document.querySelector<HTMLButtonElement>('#toggle-auto-enrich')?.addEventListener('click', () => {
    void setAutoHoverEnabled(!state.autoHoverEnabled).then(() => {
      void mount();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#refresh-state, #refresh-analysis').forEach((button) => {
    button.addEventListener('click', () => {
      void mount();
    });
  });

  document.querySelector<HTMLButtonElement>('#export-json')?.addEventListener('click', () => {
    downloadTextFile(
      buildExportFilename('json'),
      exportJobsAsJson(jobs, analyses),
      'application/json;charset=utf-8'
    );
  });

  document.querySelector<HTMLButtonElement>('#export-csv')?.addEventListener('click', () => {
    downloadTextFile(
      buildExportFilename('csv'),
      exportJobsAsCsv(jobs, analyses),
      'text/csv;charset=utf-8'
    );
  });

  document.querySelector<HTMLButtonElement>('#clear-data')?.addEventListener('click', () => {
    const confirmed = window.confirm('清空后，职位、采集记录和 AI 分析都会删除。画像和 API 设置会保留。确定继续吗？');

    if (!confirmed) {
      return;
    }

    void clearAllData().then(() => {
      uiState.selectedJobIds = [];
      uiState.expandedJobIds = [];
      void mount();
    });
  });

  bindAnalysisActions(state, jobs);
  bindSettingsActions(aiSettings);
}

function bindAnalysisActions(state: RuntimeStatePayload, jobs: Job[]): void {
  document.querySelector<HTMLButtonElement>('#analyze-pending')?.addEventListener('click', () => {
    uiState.analyzingAll = true;
    uiState.error = '';
    void mount();

    void analyzeUnanalyzedJobs()
      .then(() => {
        uiState.analyzingAll = false;
        void mount();
      })
      .catch((error) => {
        uiState.analyzingAll = false;
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
  });

  document.querySelector<HTMLButtonElement>('#analyze-selected')?.addEventListener('click', () => {
    uiState.analyzingSelected = true;
    uiState.error = '';
    void mount();

    void analyzeJobs(uiState.selectedJobIds)
      .then(() => {
        uiState.analyzingSelected = false;
        void mount();
      })
      .catch((error) => {
        uiState.analyzingSelected = false;
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
  });

  document.querySelector<HTMLButtonElement>('#toggle-select-all')?.addEventListener('click', () => {
    uiState.selectedJobIds =
      jobs.length > 0 && uiState.selectedJobIds.length === jobs.length ? [] : jobs.map((job) => job.id);
    void mount();
  });

  document.querySelector<HTMLButtonElement>('#expand-all')?.addEventListener('click', () => {
    if (uiState.expandedJobIds.length === jobs.length) {
      uiState.expandedJobIds = [];
    } else {
      uiState.expandedJobIds = jobs.map((job) => job.id);
    }
    void mount();
  });

  document.querySelectorAll<HTMLInputElement>('.job-select-input').forEach((input) => {
    input.addEventListener('change', () => {
      const jobId = input.dataset.jobId;

      if (!jobId) {
        return;
      }

      uiState.selectedJobIds = input.checked
        ? [...new Set([...uiState.selectedJobIds, jobId])]
        : uiState.selectedJobIds.filter((id) => id !== jobId);
      void mount();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.expand-button').forEach((button) => {
    button.addEventListener('click', () => {
      const jobId = button.dataset.jobId;

      if (!jobId) {
        return;
      }

      uiState.expandedJobIds = uiState.expandedJobIds.includes(jobId)
        ? uiState.expandedJobIds.filter((id) => id !== jobId)
        : [...uiState.expandedJobIds, jobId];
      void mount();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.analyze-job-button').forEach((button) => {
    button.addEventListener('click', () => {
      const jobId = button.dataset.jobId;

      if (!jobId) {
        return;
      }

      uiState.analyzingJobId = jobId;
      uiState.error = '';
      void mount();

      void analyzeJob(jobId)
        .then(() => {
          uiState.analyzingJobId = '';
          void mount();
        })
        .catch((error) => {
          uiState.analyzingJobId = '';
          uiState.error = getSafeErrorMessage(error);
          void mount();
        });
    });
  });
}

function bindSettingsActions(aiSettings: AiSettings): void {
  document.querySelector<HTMLTextAreaElement>('#profile-assist-text')?.addEventListener('input', (event) => {
    const target = event.currentTarget as HTMLTextAreaElement | null;
    uiState.profileAssistText = target?.value ?? '';
  });

  document.querySelector<HTMLButtonElement>('#enhance-profile')?.addEventListener('click', () => {
    uiState.enhancingProfile = true;
    uiState.error = '';
    void mount();

    void enhanceCandidateProfile(uiState.profileAssistText)
      .then(() => {
        uiState.enhancingProfile = false;
        void mount();
      })
      .catch((error) => {
        uiState.enhancingProfile = false;
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
  });

  document.querySelector<HTMLFormElement>('#profile-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement | null;

    if (!form) {
      return;
    }

    const formData = new FormData(form);
    const payload: CandidateProfileDraft = {
      name: String(formData.get('name') || '').trim() || undefined,
      targetRoles: splitLines(formData.get('targetRoles')),
      targetCities: splitLines(formData.get('targetCities')),
      remotePreference: normalizeRemotePreference(formData.get('remotePreference')),
      salaryExpectation: String(formData.get('salaryExpectation') || '').trim() || undefined,
      skills: splitLines(formData.get('skills')),
      strengths: splitLines(formData.get('strengths')),
      avoidKeywords: splitLines(formData.get('avoidKeywords')),
      resumeSummary: String(formData.get('resumeSummary') || '').trim()
    };

    uiState.savingProfile = true;
    uiState.error = '';
    void mount();

    void saveCandidateProfile(payload)
      .then(() => {
        uiState.savingProfile = false;
        void mount();
      })
      .catch((error) => {
        uiState.savingProfile = false;
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
  });

  document.querySelector<HTMLFormElement>('#ai-settings-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement | null;

    if (!form) {
      return;
    }

    const formData = new FormData(form);
    const nextSettings: AiSettings = {
      providerId: String(formData.get('providerId') || '').trim() || aiSettings.providerId,
      providerLabel: String(formData.get('providerLabel') || '').trim() || aiSettings.providerLabel,
      baseUrl: String(formData.get('baseUrl') || '').trim(),
      model: String(formData.get('model') || '').trim(),
      apiKey: String(formData.get('apiKey') || '').trim()
    };

    uiState.savingAiSettings = true;
    uiState.error = '';
    void mount();

    void saveAiSettings(nextSettings)
      .then(() => {
        uiState.savingAiSettings = false;
        void mount();
      })
      .catch((error) => {
        uiState.savingAiSettings = false;
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
  });
}

void mount();
