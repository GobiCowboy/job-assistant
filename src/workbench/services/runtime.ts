import type {
  AiSettings,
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
import { createMockWorkbenchData } from './mock';

const hasChromeRuntime = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.sendMessage);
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

  return {
    state: state as WorkbenchRuntimeState,
    jobs: (jobsPayload as { jobs: Job[] }).jobs,
    analyses: (jobsPayload as { analyses: Record<string, JobAnalysis | undefined> }).analyses,
    profile: (profileResponse as { profile: CandidateProfile | null }).profile ?? createDefaultCandidateProfile(),
    settings: (settingsResponse as { settings: AiSettings }).settings,
    appliedJobIds,
    resumeDrafts,
    resumeDocuments
  };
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

export async function testAiConnection(settings: AiSettings): Promise<void> {
  if (!settings.providerId.trim() || !settings.baseUrl.trim() || !settings.model.trim() || !settings.apiKey.trim()) {
    throw new Error('请先补全供应商、Base URL、模型名称和 API Key。');
  }
  if (!hasChromeRuntime) {
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    return;
  }
  await send({ type: MESSAGE_TYPE.TEST_AI_CONNECTION, settings });
}

export async function enhanceProfileModule(moduleId: ProfileModuleId, text: string): Promise<CandidateProfileModulePatch> {
  if (!hasChromeRuntime) {
    const polished = text.split('\n').map((line) => line.trimEnd()).join('\n');
    if (moduleId === 'work') return { workExperiences: [polished] };
    if (moduleId === 'projects') return { projectExperiences: [polished] };
    if (moduleId === 'education') return { educationExperiences: [polished] };
    if (moduleId === 'skills') return { skills: polished.split('\n'), strengths: [] };
    if (moduleId === 'summary') return { resumeSummary: polished };
    return {};
  }
  const response = await send({ type: MESSAGE_TYPE.ENHANCE_PROFILE_MODULE, moduleId, text });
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

export async function setAppliedJobIds(ids: string[]): Promise<void> {
  await setLocal(STORAGE_KEYS.applied, [...new Set(ids)]);
}

export async function setCaptureEnabled(enabled: boolean): Promise<void> {
  if (hasChromeRuntime) {
    await chrome.storage.local.set({ captureEnabled: enabled });
  }
}

export async function setAutoHoverEnabled(enabled: boolean): Promise<void> {
  if (hasChromeRuntime) {
    await chrome.storage.local.set({ autoHoverEnabled: enabled });
  }
}

export async function runMessage(message: RuntimeRequest): Promise<RuntimeResponse> {
  return send(message);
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

async function send(message: RuntimeRequest): Promise<RuntimeResponse> {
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
      if (!response.ok) {
        reject(new Error(response.error));
        return;
      }
      resolve(response);
    });
  });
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
