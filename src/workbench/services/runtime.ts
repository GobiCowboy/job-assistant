import type {
  AiSettings,
  AiSettingsMode,
  CandidateProfile,
  CandidateProfileDraft,
  CandidateProfileModulePatch,
  Job,
  JobAnalysis,
  ResumeDraft,
  ResumeDocument
} from '../../shared/models/job';
import { MESSAGE_TYPE, type RuntimeRequest, type RuntimeResponse } from '../../shared/types/messages';
import { createDefaultCandidateProfile } from '../../analysis';
import type { WorkbenchData, WorkbenchRuntimeState } from '../types';
import type { ProfileModuleId } from '../../shared/models/job';
import { activateAiProfile, getAiProfile, hasAiProviderConfig } from '../../shared/config/ai';
import { collectAnonymousDeviceSignal } from '../../shared/services/anonymous-trial';
import type { OfficialTrialStatus } from '../../shared/services/anonymous-trial';
import { createMockWorkbenchData } from './mock';

const hasChromeRuntime = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.sendMessage);
const PROFILE_ENHANCEMENT_MESSAGE_TIMEOUT_MS = 190_000;
const STORAGE_KEYS = {
  applied: 'appliedJobIds',
  drafts: 'resumeDraftsByBucket',
  documents: 'resumeDocumentsByBucket'
} as const;

export async function loadWorkbenchData(): Promise<WorkbenchData> {
  if (!hasChromeRuntime) {
    return createMockWorkbenchData();
  }

  const [state, jobsPayload, profileResponse, settingsResponse, appliedJobIds, resumeDrafts, resumeDocuments] = await Promise.all([
    send({ type: MESSAGE_TYPE.GET_RUNTIME_STATE }),
    send({ type: MESSAGE_TYPE.GET_JOBS }),
    send({ type: MESSAGE_TYPE.GET_CANDIDATE_PROFILE }),
    send({ type: MESSAGE_TYPE.GET_AI_SETTINGS }),
    getLocal<string[]>(STORAGE_KEYS.applied, []),
    getLocal<Record<string, ResumeDraft | undefined>>(STORAGE_KEYS.drafts, {}),
    getLocal<Record<string, ResumeDocument | undefined>>(STORAGE_KEYS.documents, {})
  ]);
  const jobsState = jobsPayload as { jobs: Job[]; analyses: Record<string, JobAnalysis | undefined> };
  let settings = (settingsResponse as { settings: AiSettings }).settings;
  let trialStatus: OfficialTrialStatus | undefined = getAiProfile(settings, 'official').apiKey ? 'existing_key' : undefined;
  if (!getAiProfile(settings, 'official').apiKey) {
    const trialResponse = await send({
      type: MESSAGE_TYPE.ENSURE_OFFICIAL_TRIAL,
      device: collectAnonymousDeviceSignal()
    }).catch(() => undefined) as { settings?: AiSettings; trialStatus?: OfficialTrialStatus } | undefined;
    settings = trialResponse?.settings ?? settings;
    trialStatus = trialResponse?.trialStatus ?? 'unavailable';
  }
  const legacyFailureIds = jobsState.jobs
    .filter((job) => isLegacyFailurePlaceholder(jobsState.analyses[job.id]))
    .map((job) => job.id);
  const analyses = { ...jobsState.analyses };
  for (const jobId of legacyFailureIds) delete analyses[jobId];
  if (hasChromeRuntime && legacyFailureIds.length) {
    await send({ type: MESSAGE_TYPE.CLEAR_JOB_ANALYSES, jobIds: legacyFailureIds }).catch(() => undefined);
  }

  return {
    state: state as WorkbenchRuntimeState,
    jobs: jobsState.jobs,
    analyses,
    profile: (profileResponse as { profile: CandidateProfile | null }).profile ?? createDefaultCandidateProfile(),
    settings,
    trialStatus,
    appliedJobIds,
    resumeDrafts,
    resumeDocuments
  };
}

function isLegacyFailurePlaceholder(analysis?: JobAnalysis): boolean {
  return Boolean(
    analysis
    && (
      analysis.provider === 'demo'
      || analysis.model === 'demo'
      || analysis.promptVersion.includes('demo-failed')
    )
  );
}

export async function saveCandidateProfile(profile: CandidateProfileDraft): Promise<CandidateProfile> {
  if (!hasChromeRuntime) {
    return { ...createDefaultCandidateProfile(), ...profile, id: 'default-profile', updatedAt: new Date().toISOString() };
  }
  const response = await send({ type: MESSAGE_TYPE.SAVE_CANDIDATE_PROFILE, profile });
  return (response as { profile: CandidateProfile }).profile;
}

export async function saveAiSettings(settings: AiSettings): Promise<AiSettings> {
  if (!hasChromeRuntime) {
    return settings;
  }
  const response = await send({ type: MESSAGE_TYPE.SAVE_AI_SETTINGS, settings });
  return (response as { settings: AiSettings }).settings;
}

export async function testAiConnection(
  settings: AiSettings,
  mode: AiSettingsMode,
  options?: { signal?: AbortSignal }
): Promise<AiSettings> {
  const candidate = activateAiProfile(settings, mode);
  if (!hasAiProviderConfig(candidate)) {
    throw new Error('请先补全供应商、Base URL、模型名称和 API Key。');
  }
  if (!hasChromeRuntime) {
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    return settings;
  }
  const response = await send({ type: MESSAGE_TYPE.TEST_AI_CONNECTION, settings, mode }, 30_000, options?.signal);
  return (response as { settings: AiSettings }).settings;
}

export async function refreshOfficialWallet(settings: AiSettings): Promise<AiSettings> {
  const candidate = activateAiProfile(settings, 'official');
  if (!hasAiProviderConfig(candidate)) {
    throw new Error('请先购买或填入求职助手使用凭证。');
  }
  if (!hasChromeRuntime) {
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    return settings;
  }
  const response = await send({ type: MESSAGE_TYPE.REFRESH_OFFICIAL_WALLET, settings });
  return (response as { settings: AiSettings }).settings;
}

export async function enhanceProfileModule(
  moduleId: ProfileModuleId,
  text: string,
  options?: { signal?: AbortSignal }
): Promise<CandidateProfileModulePatch> {
  if (!hasChromeRuntime) {
    const polished = text.split('\n').map((line) => line.trimEnd()).join('\n');
    if (moduleId === 'work') return { workExperiences: [polished] };
    if (moduleId === 'projects') return { projectExperiences: [polished] };
    if (moduleId === 'education') return { educationExperiences: [polished] };
    if (moduleId === 'skills') return { skills: polished.split('\n'), strengths: [] };
    if (moduleId === 'summary') return { resumeSummary: polished };
    return {};
  }
  const response = await send(
    { type: MESSAGE_TYPE.ENHANCE_PROFILE_MODULE, moduleId, text },
    PROFILE_ENHANCEMENT_MESSAGE_TIMEOUT_MS,
    options?.signal
  );
  return (response as { patch: CandidateProfileModulePatch }).patch;
}

export async function saveDocument(document: ResumeDocument): Promise<void> {
  const documents = await getLocal<Record<string, ResumeDocument | undefined>>(STORAGE_KEYS.documents, {});
  documents[document.bucketId] = document;
  await setLocal(STORAGE_KEYS.documents, documents);
}

export async function saveDrafts(drafts: Record<string, ResumeDraft | undefined>): Promise<void> {
  await setLocal(STORAGE_KEYS.drafts, drafts);
}

export async function saveDraft(draft: ResumeDraft): Promise<void> {
  const drafts = await getLocal<Record<string, ResumeDraft | undefined>>(STORAGE_KEYS.drafts, {});
  await setLocal(STORAGE_KEYS.drafts, upsertResumeDraftRecord(drafts, draft));
}

export function upsertResumeDraftRecord(
  drafts: Record<string, ResumeDraft | undefined>,
  draft: ResumeDraft
): Record<string, ResumeDraft | undefined> {
  return { ...drafts, [draft.bucketId]: draft };
}

export async function setAppliedJobIds(ids: string[]): Promise<void> {
  await setLocal(STORAGE_KEYS.applied, [...new Set(ids)]);
}

export async function setCaptureEnabled(enabled: boolean): Promise<void> {
  if (!hasChromeRuntime) {
    return;
  }

  // 关闭采集时同步关闭自动补全，避免页面仍在 Hover 触发详情请求
  if (!enabled) {
    await chrome.storage.local.set({ captureEnabled: false, autoHoverEnabled: false });
    return;
  }

  await chrome.storage.local.set({ captureEnabled: true });
}

export async function setAutoHoverEnabled(enabled: boolean): Promise<void> {
  if (!hasChromeRuntime) {
    return;
  }

  if (enabled) {
    const result = await chrome.storage.local.get('captureEnabled');
    // 采集关闭时不允许开启自动补全
    if (result.captureEnabled === false) {
      await chrome.storage.local.set({ autoHoverEnabled: false });
      return;
    }
  }

  await chrome.storage.local.set({ autoHoverEnabled: enabled });
}

export async function clearAllData(): Promise<void> {
  if (!hasChromeRuntime) {
    await new Promise((resolve) => window.setTimeout(resolve, 280));
    return;
  }

  const response = await send({ type: MESSAGE_TYPE.CLEAR_ALL_DATA });
  if (!('cleared' in response) || response.cleared !== true) {
    throw new Error('Background did not confirm data clearing.');
  }
}

export async function runMessage(
  message: RuntimeRequest,
  options?: { timeoutMs?: number; signal?: AbortSignal }
): Promise<RuntimeResponse> {
  return send(message, options?.timeoutMs, options?.signal);
}

export async function setWorkbenchWindowMode(mode: 'half' | 'maximized'): Promise<void> {
  if (!hasChromeRuntime) {
    return;
  }

  const current = await chrome.windows.getCurrent();
  if (!current.id) {
    return;
  }

  if (mode === 'maximized') {
    await chrome.windows.update(current.id, { state: 'maximized' });
    return;
  }

  await chrome.windows.update(current.id, { state: 'normal' });
  const anchor = await chrome.windows.getLastFocused();
  const width = Math.max(960, Math.round((anchor.width ?? 1440) * 0.62));
  await chrome.windows.update(current.id, {
    width,
    height: Math.max(720, (anchor.height ?? 900) - 48),
    left: Math.max(0, (anchor.left ?? 0) + (anchor.width ?? 1440) - width - 24),
    top: (anchor.top ?? 0) + 24
  });
}

async function send(
  message: RuntimeRequest,
  timeoutMs = 30_000,
  signal?: AbortSignal
): Promise<RuntimeResponse> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    };
    const abort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(createAbortError());
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`请求超时（${Math.round(timeoutMs / 1000)} 秒）。请检查 API 设置、网络，或重新加载扩展。`));
    }, timeoutMs);

    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });

    chrome.runtime.sendMessage(message, (response: RuntimeResponse | undefined) => {
      if (settled) return;
      settled = true;
      cleanup();

      const runtimeError = chrome.runtime.lastError;
      if (runtimeError) {
        reject(new Error(runtimeError.message));
        return;
      }
      if (!response) {
        reject(new Error('Background returned empty response.'));
        return;
      }
      if (!response.ok) {
        reject(new Error(response.error));
        return;
      }
      resolve(response);
    });
  });
}

function createAbortError(): Error {
  const error = new Error('用户已停止等待。');
  error.name = 'AbortError';
  return error;
}

export function isAbortError(cause: unknown): boolean {
  return cause instanceof Error && cause.name === 'AbortError';
}

async function getLocal<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeRuntime) {
    const result = await chrome.storage.local.get(key);
    return (result[key] as T | undefined) ?? fallback;
  }
  const raw = window.localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : fallback;
}

async function setLocal<T>(key: string, value: T): Promise<void> {
  if (hasChromeRuntime) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(value));
}
