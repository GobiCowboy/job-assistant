import './styles.css';
import { createLogger } from '../logging';
import { exportAnalysisResultsAsJson, exportJobsAsCsv, exportJobsAsJson } from '../export';
import {
  buildResumeHtmlDocument,
  buildResumePlan,
  getDefaultResumeTemplateId,
  isResumeTemplateId,
  isResumeDraftReady
} from '../resume';
import type { ResumeTemplateId } from '../resume';
import type { AiSettings, CandidateProfile, CandidateProfileDraft, Job, JobAnalysis, ResumeDraft } from '../shared/models/job';
import { MESSAGE_TYPE, type RuntimeResponse } from '../shared/types/messages';
import { getSafeErrorMessage } from '../shared/utils/runtime';
import {
  buildAnalysisExportFilename,
  buildExportFilename,
  escapeHtml,
  filterJobsByBucket,
  normalizeRemotePreference,
  splitLines,
  syncSelectionState
} from './helpers';
import { renderApp, type JobsPayload, type RuntimeStatePayload } from './render';
import { uiState, type PopupTab } from './state';

const logger = createLogger();

interface MountOptions {
  preserveScroll?: boolean;
}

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

async function setCaptureEnabled(enabled: boolean): Promise<void> {
  if (!enabled) {
    await chrome.storage.local.set({
      captureEnabled: false,
      autoHoverEnabled: false
    });
    return;
  }

  await chrome.storage.local.set({
    captureEnabled: true
  });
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

async function clearJobAnalyses(jobIds: string[]): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.CLEAR_JOB_ANALYSES,
    jobIds
  });

  if (!('clearedJobIds' in response)) {
    throw new Error('Background did not confirm analysis clearing.');
  }
}

async function generateResumeDraft(bucketId: string, templateId: ResumeTemplateId): Promise<ResumeDraft> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GENERATE_RESUME_DRAFT,
    bucketId,
    templateId
  });

  if (!('draft' in response)) {
    throw new Error('Background did not return resume draft payload.');
  }

  return response.draft;
}

async function setAutoHoverEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    const result = await chrome.storage.local.get('captureEnabled');
    if (result.captureEnabled === false) {
      await chrome.storage.local.set({ autoHoverEnabled: false });
      return;
    }
  }

  await chrome.storage.local.set({
    autoHoverEnabled: enabled
  });
}

async function getAppliedJobIds(): Promise<string[]> {
  const result = await chrome.storage.local.get('appliedJobIds');
  return Array.isArray(result.appliedJobIds) ? result.appliedJobIds.filter((item) => typeof item === 'string') : [];
}

async function setAppliedJobIds(jobIds: string[]): Promise<void> {
  await chrome.storage.local.set({
    appliedJobIds: [...new Set(jobIds)]
  });
}

async function getResumePlanGenerated(): Promise<boolean> {
  const result = await chrome.storage.local.get('resumePlanGenerated');
  return result.resumePlanGenerated === true;
}

async function setResumePlanGenerated(generated: boolean): Promise<void> {
  await chrome.storage.local.set({
    resumePlanGenerated: generated
  });
}

async function getResumeDrafts(): Promise<Record<string, ResumeDraft | undefined>> {
  const result = await chrome.storage.local.get('resumeDraftsByBucket');
  const source = result.resumeDraftsByBucket;

  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return {};
  }

  return source as Record<string, ResumeDraft | undefined>;
}

async function setResumeDrafts(drafts: Record<string, ResumeDraft | undefined>): Promise<void> {
  await chrome.storage.local.set({
    resumeDraftsByBucket: drafts
  });
}

async function getSelectedResumeTemplateId(): Promise<ResumeTemplateId> {
  const result = await chrome.storage.local.get('selectedResumeTemplateId');
  return typeof result.selectedResumeTemplateId === 'string' && isResumeTemplateId(result.selectedResumeTemplateId)
    ? result.selectedResumeTemplateId
    : getDefaultResumeTemplateId();
}

async function setSelectedResumeTemplateId(templateId: ResumeTemplateId): Promise<void> {
  await chrome.storage.local.set({
    selectedResumeTemplateId: templateId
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

function openHtmlForPdfPrint(html: string): void {
  const printableHtml = html.replace(
    '</body>',
    '<script>window.addEventListener("load",()=>setTimeout(()=>window.print(),120));</script></body>'
  );
  const blob = new Blob([printableHtml], {
    type: 'text/html;charset=utf-8'
  });
  const objectUrl = URL.createObjectURL(blob);
  const printWindow = window.open(objectUrl, '_blank');

  if (!printWindow) {
    URL.revokeObjectURL(objectUrl);
    throw new Error('浏览器阻止了打印窗口，请允许弹窗后重试。');
  }

  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

function getActiveScrollTop(): number {
  return document.querySelector<HTMLElement>('.tab-pane-scroll')?.scrollTop ?? window.scrollY;
}

function restoreActiveScrollTop(scrollTop: number): void {
  window.requestAnimationFrame(() => {
    const scrollPane = document.querySelector<HTMLElement>('.tab-pane-scroll');

    if (scrollPane) {
      scrollPane.scrollTop = scrollTop;
      return;
    }

    window.scrollTo(0, scrollTop);
  });
}

async function mount(options: MountOptions = {}): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');

  if (!app) {
    return;
  }

  const scrollTop = options.preserveScroll ? getActiveScrollTop() : 0;

  try {
    const [state, jobsPayload, profile, aiSettings, appliedJobIds, resumePlanGenerated, resumeDrafts, selectedResumeTemplateId] =
      await Promise.all([
        fetchRuntimeState(),
        fetchJobs(),
        fetchCandidateProfile(),
        fetchAiSettings(),
        getAppliedJobIds(),
        getResumePlanGenerated(),
        getResumeDrafts(),
        getSelectedResumeTemplateId()
      ]);

    const jobs = jobsPayload.jobs;
    const nextSelectionState = syncSelectionState(jobs, uiState.selectedJobIds, uiState.expandedJobIds);
    uiState.selectedJobIds = nextSelectionState.selectedJobIds;
    uiState.expandedJobIds = nextSelectionState.expandedJobIds;
    uiState.appliedJobIds = appliedJobIds.filter((jobId) => jobs.some((job) => job.id === jobId));
    uiState.resumePlanGenerated = resumePlanGenerated;
    uiState.resumeDrafts = resumeDrafts;
    uiState.selectedResumeTemplateId = selectedResumeTemplateId;

    app.innerHTML = renderApp(state, jobsPayload, profile, aiSettings);
    bindSharedActions(state, jobs, jobsPayload.analyses, profile, aiSettings);
    if (options.preserveScroll) {
      restoreActiveScrollTop(scrollTop);
    }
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
          <h1 class="title">Job助手</h1>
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
  profile: CandidateProfile | null,
  aiSettings: AiSettings
): void {
  document.querySelectorAll<HTMLButtonElement>('.tab-button').forEach((button) => {
    button.addEventListener('click', () => {
      const nextTab = button.dataset.tab as PopupTab | undefined;
      if (!nextTab) {
        return;
      }
      uiState.activeTab = nextTab;
      if (nextTab === 'settings') {
        uiState.activeSettingsPanel = 'profile';
      }
      uiState.notice = '';
      void mount();
    });
  });

  document.querySelector<HTMLButtonElement>('.back-home-button')?.addEventListener('click', () => {
    uiState.activeTab = 'capture';
    uiState.notice = '';
    void mount();
  });

  document.querySelector<HTMLButtonElement>('#toggle-auto-enrich')?.addEventListener('click', () => {
    void setAutoHoverEnabled(!state.autoHoverEnabled).then(() => {
      void mount();
    });
  });

  document.querySelector<HTMLButtonElement>('.capture-switch')?.addEventListener('click', () => {
    void setCaptureEnabled(!state.captureEnabled).then(() => {
      void mount();
    });
  });

  document
    .querySelectorAll<HTMLButtonElement>(
      '#refresh-state, #refresh-analysis, .refresh-state-button, .refresh-analysis-button'
    )
    .forEach((button) => {
      button.addEventListener('click', () => {
        void mount();
      });
    });

  document.querySelectorAll<HTMLButtonElement>('.api-settings-button').forEach((button) => {
    button.addEventListener('click', () => {
      uiState.activeTab = 'settings';
      uiState.activeSettingsPanel = 'api';
      uiState.notice = '';
      void mount();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.profile-settings-button').forEach((button) => {
    button.addEventListener('click', () => {
      uiState.activeTab = 'settings';
      uiState.activeSettingsPanel = 'profile';
      uiState.notice = '';
      void mount();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.resume-bucket-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const bucketId = button.dataset.resumeBucketId;

      if (!bucketId) {
        return;
      }

      uiState.expandedResumeBucketIds = uiState.expandedResumeBucketIds.includes(bucketId)
        ? uiState.expandedResumeBucketIds.filter((id) => id !== bucketId)
        : [...uiState.expandedResumeBucketIds, bucketId];
      toggleResumeBucketCard(button, bucketId);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.resume-jobs-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const bucketId = button.dataset.resumeBucketId;

      if (!bucketId) {
        return;
      }

      uiState.expandedResumeJobsBucketIds = uiState.expandedResumeJobsBucketIds.includes(bucketId)
        ? uiState.expandedResumeJobsBucketIds.filter((id) => id !== bucketId)
        : [...uiState.expandedResumeJobsBucketIds, bucketId];
      toggleResumeJobsPanel(button);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#export-json, .export-json-button').forEach((button) => {
    button.addEventListener('click', () => {
      downloadTextFile(
        buildExportFilename('json'),
        exportJobsAsJson(jobs, analyses),
        'application/json;charset=utf-8'
      );
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.export-analysis-json-button').forEach((button) => {
    button.addEventListener('click', () => {
      downloadTextFile(
        buildAnalysisExportFilename(),
        exportAnalysisResultsAsJson(jobs, analyses),
        'application/json;charset=utf-8'
      );
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#export-csv, .export-csv-button').forEach((button) => {
    button.addEventListener('click', () => {
      downloadTextFile(
        buildExportFilename('csv'),
        exportJobsAsCsv(jobs, analyses),
        'text/csv;charset=utf-8'
      );
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.print-resume-pdf').forEach((button) => {
    button.addEventListener('click', () => {
      const bucketId = button.dataset.resumeBucketId;

      if (!profile || !bucketId) {
        return;
      }

      const plan = buildResumePlan(jobs, analyses, profile);
      const bucket = plan.buckets.find((item) => item.id === bucketId);

      if (!bucket) {
        return;
      }

      const draft = uiState.resumeDrafts[bucket.id];

      if (!isResumeDraftReady(draft, bucket.id)) {
        uiState.error = '请先点击“生成 AI 简历”，生成合格草稿后再打印 PDF。';
        void mount();
        return;
      }

      try {
        openHtmlForPdfPrint(
          buildResumeHtmlDocument(bucket, jobs, profile, draft, {
            templateId: uiState.selectedResumeTemplateId
          })
        );
      } catch (error) {
        uiState.error = getSafeErrorMessage(error);
        void mount();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.resume-template-card').forEach((button) => {
    button.addEventListener('click', () => {
      const templateId = button.dataset.resumeTemplateId;

      if (!templateId || !isResumeTemplateId(templateId)) {
        return;
      }

      uiState.selectedResumeTemplateId = templateId;
      void setSelectedResumeTemplateId(templateId).then(() => {
        void mount();
      });
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.generate-resume-draft').forEach((button) => {
    button.addEventListener('click', () => {
      const bucketId = button.dataset.resumeBucketId;

      if (!bucketId) {
        return;
      }

      uiState.generatingResumeBucketId = bucketId;
      uiState.error = '';
      uiState.notice = '正在生成 AI 简历草稿...';
      void mount({ preserveScroll: true });

      void generateResumeDraft(bucketId, uiState.selectedResumeTemplateId)
        .then(async (draft) => {
          const nextDrafts = {
            ...uiState.resumeDrafts,
            [bucketId]: draft
          };
          uiState.resumeDrafts = nextDrafts;
          uiState.generatingResumeBucketId = '';
          uiState.notice = 'AI 简历草稿已生成，可以下载 PDF。';
          await setResumeDrafts(nextDrafts);
          void mount({ preserveScroll: true });
        })
        .catch((error) => {
          uiState.generatingResumeBucketId = '';
          uiState.error = getSafeErrorMessage(error);
          void mount({ preserveScroll: true });
        });
    });
  });

  document.querySelector<HTMLButtonElement>('#generate-resume-plan')?.addEventListener('click', () => {
    uiState.resumePlanGenerated = true;
    uiState.expandedResumeBucketIds = [];
    uiState.expandedResumeJobsBucketIds = [];
    uiState.error = '';
    void setResumePlanGenerated(true).then(() => {
      void mount();
    });
  });

  document.querySelectorAll<HTMLInputElement>('.resume-applied-checkbox').forEach((input) => {
    input.addEventListener('change', () => {
      const jobId = input.dataset.jobId;

      if (!jobId) {
        return;
      }

      uiState.appliedJobIds = input.checked
        ? [...new Set([...uiState.appliedJobIds, jobId])]
        : uiState.appliedJobIds.filter((id) => id !== jobId);

      moveResumeJobRowAfterAppliedChange(input);

      void setAppliedJobIds(uiState.appliedJobIds).catch((error) => {
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
    });
  });

  document.querySelector<HTMLButtonElement>('#clear-data')?.addEventListener('click', () => {
    const confirmed = window.confirm('清空后，职位、采集记录、AI 分析和简历产物都会删除。画像和 API 设置会保留。确定继续吗？');

    if (!confirmed) {
      return;
    }

    void clearAllData().then(() => {
      uiState.selectedJobIds = [];
      uiState.expandedJobIds = [];
      uiState.appliedJobIds = [];
      uiState.resumePlanGenerated = false;
      uiState.resumeDrafts = {};
      void Promise.all([setAppliedJobIds([]), setResumePlanGenerated(false), setResumeDrafts({})]).then(() => {
        void mount();
      });
    });
  });

  bindAnalysisActions(state, jobs, analyses);
  bindSettingsActions(aiSettings);
}

function moveResumeJobRowAfterAppliedChange(input: HTMLInputElement): void {
  const row = input.closest<HTMLElement>('.resume-bucket-job');
  const list = row?.parentElement;

  if (!row || !list) {
    return;
  }

  row.dataset.applied = input.checked ? 'true' : 'false';
  row.classList.toggle('resume-bucket-job-applied', input.checked);
  updateResumeAppliedCount(row);

  if (input.checked) {
    list.append(row);
    return;
  }

  const firstAppliedRow = Array.from(list.querySelectorAll<HTMLElement>('.resume-bucket-job')).find(
    (item) => item !== row && item.dataset.applied === 'true'
  );

  if (firstAppliedRow) {
    list.insertBefore(row, firstAppliedRow);
    return;
  }

  list.prepend(row);
}

function updateResumeAppliedCount(row: HTMLElement): void {
  const panel = row.closest<HTMLElement>('.resume-bucket-jobs-panel');
  const counter = panel?.querySelector<HTMLElement>('[data-resume-applied-count]');

  if (!panel || !counter) {
    return;
  }

  const rows = Array.from(panel.querySelectorAll<HTMLElement>('.resume-bucket-job'));
  const appliedCount = rows.filter((item) => item.dataset.applied === 'true').length;
  counter.textContent = `已投 ${appliedCount}/${rows.length}`;
}

function toggleResumeBucketCard(button: HTMLButtonElement, bucketId: string): void {
  const card = button.closest<HTMLElement>('.resume-bucket-card');
  const body = card?.querySelector<HTMLElement>('.resume-bucket-body');
  const expanded = uiState.expandedResumeBucketIds.includes(bucketId);

  if (!card || !body) {
    return;
  }

  card.classList.toggle('resume-bucket-card-collapsed', !expanded);
  body.hidden = !expanded;
  body.classList.toggle('is-hidden', !expanded);
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

function toggleResumeJobsPanel(button: HTMLButtonElement): void {
  const panel = button.closest<HTMLElement>('.resume-bucket-jobs-panel');
  const list = panel?.querySelector<HTMLElement>('.resume-bucket-jobs');
  const expanded = button.getAttribute('aria-expanded') !== 'true';

  if (!panel || !list) {
    return;
  }

  panel.classList.toggle('resume-bucket-jobs-panel-collapsed', !expanded);
  list.hidden = !expanded;
  list.classList.toggle('is-hidden', !expanded);
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

function toggleAnalysisJobRow(button: HTMLButtonElement, expanded: boolean): void {
  const row = button.closest<HTMLElement>('.job-item');
  const body = row?.querySelector<HTMLElement>('.job-expanded-body');

  if (!row || !body) {
    return;
  }

  row.classList.toggle('job-item-expanded', expanded);
  body.hidden = !expanded;
  button.textContent = expanded ? '▾' : '▸';
  button.setAttribute('aria-label', expanded ? '收起' : '展开');
  button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}

function toggleVisibleAnalysisRows(jobIds: string[], expanded: boolean): void {
  for (const jobId of jobIds) {
    const button = document.querySelector<HTMLButtonElement>(`.expand-button[data-job-id="${CSS.escape(jobId)}"]`);

    if (button) {
      toggleAnalysisJobRow(button, expanded);
    }
  }
}

function bindAnalysisActions(
  state: RuntimeStatePayload,
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>
): void {
  const analysisMap = analyses;

  function getVisibleJobs(): Job[] {
    return filterJobsByBucket(jobs, analysisMap, uiState.activeAnalysisBucket);
  }

  function getVisibleJobIds(): string[] {
    return getVisibleJobs().map((job) => job.id);
  }

  function getSelectedVisibleJobIds(): string[] {
    const visibleJobIds = new Set(getVisibleJobIds());
    return uiState.selectedJobIds.filter((jobId) => visibleJobIds.has(jobId));
  }

  function ensureAnalysisReady(): boolean {
    const missingItems: string[] = [];

    if (!state.analysis.profileConfigured) {
      missingItems.push('求职画像');
    }

    if (!state.analysis.providerConfigured) {
      missingItems.push('API 配置');
    }

    if (missingItems.length === 0) {
      return true;
    }

    window.alert(`开始分析前，请先到“设置”页补齐：${missingItems.join('、')}`);
    uiState.activeTab = 'settings';
    uiState.activeSettingsPanel = !state.analysis.providerConfigured ? 'api' : 'profile';
    void mount();
    return false;
  }

  document.querySelector<HTMLButtonElement>('#analyze-selected')?.addEventListener('click', () => {
    if (!ensureAnalysisReady()) {
      return;
    }

    const selectedVisibleJobIds = getSelectedVisibleJobIds();

    if (selectedVisibleJobIds.length === 0) {
      return;
    }

    uiState.analyzingSelected = true;
    uiState.error = '';
    void mount();

    void analyzeJobs(selectedVisibleJobIds)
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

  document.querySelectorAll<HTMLButtonElement>('[data-analysis-bucket]').forEach((button) => {
    button.addEventListener('click', () => {
      const bucket = button.dataset.analysisBucket;

      if (bucket !== 'pending' && bucket !== 'apply' && bucket !== 'consider' && bucket !== 'skip') {
        return;
      }

      uiState.activeAnalysisBucket = bucket;
      void mount();
    });
  });

  document.querySelector<HTMLInputElement>('#toggle-select-visible-checkbox')?.addEventListener('change', () => {
    const visibleJobIds = getVisibleJobIds();
    const selectedVisibleJobIds = new Set(getSelectedVisibleJobIds());
    const allVisibleSelected = visibleJobIds.length > 0 && selectedVisibleJobIds.size === visibleJobIds.length;

    if (allVisibleSelected) {
      uiState.selectedJobIds = uiState.selectedJobIds.filter((jobId) => !selectedVisibleJobIds.has(jobId));
    } else {
      uiState.selectedJobIds = [...new Set([...uiState.selectedJobIds, ...visibleJobIds])];
    }

    void mount();
  });

  document.querySelector<HTMLButtonElement>('#toggle-expand-visible')?.addEventListener('click', () => {
    const visibleJobIds = getVisibleJobIds();
    const allVisibleExpanded =
      visibleJobIds.length > 0 && visibleJobIds.every((jobId) => uiState.expandedJobIds.includes(jobId));

    if (allVisibleExpanded) {
      uiState.expandedJobIds = uiState.expandedJobIds.filter((jobId) => !visibleJobIds.includes(jobId));
    } else {
      uiState.expandedJobIds = [...new Set([...uiState.expandedJobIds, ...visibleJobIds])];
    }

    toggleVisibleAnalysisRows(visibleJobIds, !allVisibleExpanded);
  });

  document.querySelector<HTMLButtonElement>('#clear-selected-analysis')?.addEventListener('click', () => {
    const selectedVisibleJobIds = getSelectedVisibleJobIds();

    if (selectedVisibleJobIds.length === 0) {
      return;
    }

    const confirmed = window.confirm(`清空后，这 ${selectedVisibleJobIds.length} 条职位会回到“未分析”。确定继续吗？`);

    if (!confirmed) {
      return;
    }

    void clearJobAnalyses(selectedVisibleJobIds)
      .then(() => {
        uiState.selectedJobIds = uiState.selectedJobIds.filter((jobId) => !selectedVisibleJobIds.includes(jobId));
        void mount();
      })
      .catch((error) => {
        uiState.error = getSafeErrorMessage(error);
        void mount();
      });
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
      toggleAnalysisJobRow(button, uiState.expandedJobIds.includes(jobId));
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.analyze-job-button').forEach((button) => {
    button.addEventListener('click', () => {
      const jobId = button.dataset.jobId;

      if (!jobId) {
        return;
      }

      if (!ensureAnalysisReady()) {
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
    uiState.notice = '';
    void mount();

    void enhanceCandidateProfile(uiState.profileAssistText)
      .then(async () => {
        uiState.enhancingProfile = false;
        uiState.resumePlanGenerated = false;
        uiState.resumeDrafts = {};
        await Promise.all([setResumePlanGenerated(false), setResumeDrafts({})]);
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
      profilePhotoDataUrl: String(formData.get('profilePhotoDataUrl') || '').trim() || undefined,
      age: String(formData.get('age') || '').trim() || undefined,
      phone: String(formData.get('phone') || '').trim() || undefined,
      email: String(formData.get('email') || '').trim() || undefined,
      currentCity: String(formData.get('currentCity') || '').trim() || undefined,
      targetRoles: splitLines(formData.get('targetRoles')),
      targetCities: splitLines(formData.get('targetCities')),
      remotePreference: normalizeRemotePreference(formData.get('remotePreference')),
      salaryExpectation: String(formData.get('salaryExpectation') || '').trim() || undefined,
      skills: splitLines(formData.get('skills')),
      strengths: splitLines(formData.get('strengths')),
      workExperiences: splitLines(formData.get('workExperiences')),
      projectExperiences: splitLines(formData.get('projectExperiences')),
      educationExperiences: splitLines(formData.get('educationExperiences')),
      avoidKeywords: splitLines(formData.get('avoidKeywords')),
      resumeSummary: String(formData.get('resumeSummary') || '').trim()
    };

    uiState.savingProfile = true;
    uiState.error = '';
    uiState.notice = '';
    void mount();

    void saveCandidateProfile(payload)
      .then(async () => {
        uiState.savingProfile = false;
        uiState.notice = '资料已保存';
        uiState.profilePhotoTouched = false;
        uiState.resumePlanGenerated = false;
        uiState.resumeDrafts = {};
        await Promise.all([setResumePlanGenerated(false), setResumeDrafts({})]);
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
    uiState.notice = '';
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

  document.querySelector<HTMLInputElement>('#profile-photo-input')?.addEventListener('change', (event) => {
    const input = event.currentTarget as HTMLInputElement | null;
    const file = input?.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      uiState.error = '请选择图片文件作为个人照片。';
      void mount();
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      uiState.profilePhotoDataUrl = typeof reader.result === 'string' ? reader.result : '';
      uiState.profilePhotoTouched = true;
      uiState.error = '';
      void mount();
    };
    reader.onerror = () => {
      uiState.error = '个人照片读取失败。';
      void mount();
    };
    reader.readAsDataURL(file);
  });

  document.querySelector<HTMLButtonElement>('#clear-profile-photo')?.addEventListener('click', () => {
    uiState.profilePhotoDataUrl = '';
    uiState.profilePhotoTouched = true;
    void mount();
  });
}

void mount();
