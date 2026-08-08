import { createLogger } from '../logging';
import { MESSAGE_TYPE, type RuntimeRequest, type RuntimeResponse } from '../shared/types/messages';
import type {
  AnalysisRun,
  AiProviderProfile,
  AiSettings,
  AiSettingsMode,
  CandidateProfile,
  CandidateProfileDraft,
  JobAnalysis,
  ProfileModuleId
} from '../shared/models/job';
import {
  activateAiProfile,
  getAiProfile,
  normalizeAiSettings,
  updateAiProfile
} from '../shared/config/ai';
import type { OfficialWalletSnapshot } from '../shared/services/official-api';
import { getSafeErrorMessage } from '../shared/utils/runtime';
import { createRuntimeStorage } from '../storage';
import { parseRawCapture } from '../parser';
import { createPlatformRawCapture } from '../capture';
import { findPlatformAdapter } from '../adapters';
import type { CaptureDebugState } from '../shared/models/job';
import {
  ANALYSIS_PROMPT_VERSION,
  analyzeJobWithProvider,
  buildSkillInsight,
  createDefaultCandidateProfile,
  DEFAULT_PROFILE_ID,
  testAiProviderConnection
} from '../analysis';
import { enhanceCandidateProfileModule, enhanceCandidateProfileText } from '../analysis';
import { buildResumePlan, generateResumeDraftWithProvider, getDefaultResumeTemplateId, isResumeTemplateId } from '../resume';
import { createOfficialTrialCoordinator } from './official-trial';

const logger = createLogger();
const storage = createRuntimeStorage();

const DEFAULT_DEBUG_STATE: CaptureDebugState = {
  observedCaptureCount: 0,
  parsedRecordCount: 0,
  lastObservedUrl: '',
  lastObservedSource: '',
  lastError: '',
  recentObservedUrls: []
};

/** In-memory cache; service worker may die, so also persist to session storage. */
let popupWindowId: number | undefined;
const POPUP_WINDOW_ID_KEY = 'workbenchWindowId';
const POPUP_WINDOW_WIDTH = 1120;
const POPUP_WINDOW_HEIGHT = 820;
const POPUP_WINDOW_MIN_WIDTH = 960;
const POPUP_WINDOW_MARGIN = 24;
const activeJobAnalyses = new Map<string, Promise<RuntimeResponse>>();
const ensureOfficialTrialState = createOfficialTrialCoordinator(storage, logger);

function getPopupUrl(): string {
  return chrome.runtime.getURL('popup.html');
}

async function rememberPopupWindowId(windowId: number | undefined): Promise<void> {
  popupWindowId = windowId;
  if (windowId === undefined) {
    await chrome.storage.session.remove(POPUP_WINDOW_ID_KEY);
    return;
  }
  await chrome.storage.session.set({ [POPUP_WINDOW_ID_KEY]: windowId });
}

async function readStoredPopupWindowId(): Promise<number | undefined> {
  const result = await chrome.storage.session.get(POPUP_WINDOW_ID_KEY);
  const value = result[POPUP_WINDOW_ID_KEY];
  return typeof value === 'number' ? value : undefined;
}

async function windowStillExists(windowId: number): Promise<boolean> {
  try {
    const window = await chrome.windows.get(windowId);
    return Boolean(window?.id);
  } catch {
    return false;
  }
}

async function findExistingWorkbenchWindowId(): Promise<number | undefined> {
  const candidateIds = [popupWindowId, await readStoredPopupWindowId()].filter(
    (id): id is number => typeof id === 'number'
  );

  for (const id of candidateIds) {
    if (await windowStillExists(id)) {
      return id;
    }
  }

  const popupUrl = getPopupUrl();
  const windows = await chrome.windows.getAll({ populate: true });
  for (const window of windows) {
    const hasWorkbenchTab = window.tabs?.some((tab) => {
      const url = tab.url || tab.pendingUrl || '';
      return url === popupUrl || url.startsWith(`${popupUrl}?`) || url.startsWith(`${popupUrl}#`);
    });
    if (hasWorkbenchTab && typeof window.id === 'number') {
      return window.id;
    }
  }

  return undefined;
}

async function focusWorkbenchWindow(windowId: number): Promise<void> {
  const window = await chrome.windows.get(windowId);
  const patch: chrome.windows.UpdateInfo = { focused: true, drawAttention: true };
  if (window.state === 'minimized') {
    patch.state = 'normal';
  }
  await chrome.windows.update(windowId, patch);
  await rememberPopupWindowId(windowId);
}

async function createWorkbenchWindow(bounds: {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
} = {}): Promise<void> {
  const window = await chrome.windows.create({
    ...bounds,
    url: getPopupUrl(),
    type: 'popup',
    width: bounds.width ?? POPUP_WINDOW_WIDTH,
    height: bounds.height ?? POPUP_WINDOW_HEIGHT,
    focused: true
  });
  await rememberPopupWindowId(window?.id);
}

async function openPersistentPopup(anchorWindowId?: number): Promise<void> {
  const existingId = await findExistingWorkbenchWindowId();
  if (existingId !== undefined) {
    try {
      await focusWorkbenchWindow(existingId);
      return;
    } catch {
      await rememberPopupWindowId(undefined);
    }
  }

  if (anchorWindowId === undefined) {
    await createWorkbenchWindow();
    return;
  }

  try {
    const anchorWindow = await chrome.windows.get(anchorWindowId);
    const anchorLeft = anchorWindow.left ?? 0;
    const anchorTop = anchorWindow.top ?? 0;
    const anchorWidth = anchorWindow.width ?? POPUP_WINDOW_WIDTH;
    const anchorHeight = anchorWindow.height ?? POPUP_WINDOW_HEIGHT;
    const workbenchWidth = Math.max(POPUP_WINDOW_MIN_WIDTH, Math.round(anchorWidth * 0.62));
    const workbenchHeight = Math.max(720, anchorHeight - 48);

    await createWorkbenchWindow({
      left: Math.max(anchorLeft, Math.round(anchorLeft + anchorWidth - workbenchWidth - POPUP_WINDOW_MARGIN)),
      top: Math.round(anchorTop + POPUP_WINDOW_MARGIN),
      width: workbenchWidth,
      height: workbenchHeight
    });
  } catch {
    await createWorkbenchWindow();
  }
}

async function getAutoHoverEnabled(): Promise<boolean> {
  const result = await chrome.storage.local.get('autoHoverEnabled');
  return result.autoHoverEnabled === true;
}

async function getCaptureEnabled(): Promise<boolean> {
  const result = await chrome.storage.local.get('captureEnabled');
  return result.captureEnabled !== false;
}

async function getDebugState(): Promise<CaptureDebugState> {
  const result = await chrome.storage.local.get('captureDebugState');
  return {
    ...DEFAULT_DEBUG_STATE,
    ...(result.captureDebugState as Partial<CaptureDebugState> | undefined)
  };
}

async function updateDebugState(patch: Partial<CaptureDebugState>): Promise<void> {
  const currentState = await getDebugState();
  await chrome.storage.local.set({
    captureDebugState: {
      ...currentState,
      ...patch
    }
  });
}

async function getRuntimeState(): Promise<RuntimeResponse> {
  return {
    ok: true,
    captureEnabled: await getCaptureEnabled(),
    autoHoverEnabled: await getAutoHoverEnabled(),
    stats: await storage.getRuntimeStats(),
    debug: await getDebugState(),
    analysis: await storage.getAnalysisStats()
  };
}

async function getJobsState(): Promise<RuntimeResponse> {
  const profileId = DEFAULT_PROFILE_ID;

  return {
    ok: true,
    jobs: await storage.getJobs(),
    analyses: await storage.getJobAnalysisMap(profileId)
  };
}

async function getCandidateProfileState(): Promise<RuntimeResponse> {
  return {
    ok: true,
    profile: await storage.getCandidateProfile()
  };
}

async function getAiSettingsState(): Promise<RuntimeResponse> {
  return {
    ok: true,
    settings: await storage.getAiSettings()
  };
}

async function saveCandidateProfileState(profileDraft: CandidateProfileDraft): Promise<RuntimeResponse> {
  const currentProfile = (await storage.getCandidateProfile()) ?? createDefaultCandidateProfile();
  const nextProfile: CandidateProfile = {
    ...currentProfile,
    ...profileDraft,
    id: DEFAULT_PROFILE_ID,
    updatedAt: new Date().toISOString()
  };

  await storage.saveCandidateProfile(nextProfile);

  logger.info({
    module: 'analysis',
    action: 'candidate_profile_saved',
    message: 'Saved candidate profile and retained existing analysis history.',
    meta: {
      profileId: nextProfile.id
    }
  });

  return {
    ok: true,
    profile: nextProfile
  };
}

async function saveAiSettingsState(settings: AiSettings): Promise<RuntimeResponse> {
  let normalized = normalizeAiSettings(settings);
  normalized = updateAiProfile(normalized, 'official', cleanProviderProfile(getAiProfile(normalized, 'official')));
  normalized = updateAiProfile(normalized, 'custom', cleanProviderProfile(getAiProfile(normalized, 'custom')));
  normalized = activateAiProfile(normalized, settings.activeMode ?? normalized.activeMode ?? 'official');
  await storage.saveAiSettings(normalized);

  logger.info({
    module: 'analysis',
    action: 'ai_settings_saved',
    message: 'Saved AI provider settings.',
    meta: {
      providerLabel: settings.providerLabel || settings.providerId
    }
  });

  return {
    ok: true,
    settings: await storage.getAiSettings()
  };
}

async function testAiConnectionState(settings: AiSettings, mode: AiSettingsMode): Promise<RuntimeResponse> {
  const normalized = normalizeAiSettings(settings);
  const candidate = activateAiProfile(normalized, mode);
  const testedAt = new Date().toISOString();
  try {
    const wallet = await testAiProviderConnection(candidate);
    let next = updateAiProfile(normalized, mode, {
      connectionStatus: 'success',
      lastTestedAt: testedAt,
      lastTestError: ''
    });
    if (mode === 'official' && wallet) {
      next = mergeOfficialWallet(next, wallet);
    }
    await storage.saveAiSettings(next);
    return {
      ok: true,
      providerLabel: candidate.providerLabel || candidate.providerId,
      model: candidate.model,
      settings: next
    };
  } catch (error) {
    const failed = updateAiProfile(normalized, mode, {
      connectionStatus: 'failed',
      lastTestedAt: testedAt,
      lastTestError: getSafeErrorMessage(error)
    });
    await storage.saveAiSettings(failed);
    throw error;
  }
}

async function refreshOfficialWalletState(settings: AiSettings): Promise<RuntimeResponse> {
  const normalized = normalizeAiSettings(settings);
  const official = activateAiProfile(normalized, 'official');
  const wallet = await testAiProviderConnection(official);
  if (!wallet) {
    throw new Error('官方服务未返回钱包信息。');
  }

  const next = mergeOfficialWallet(normalized, wallet);
  await storage.saveAiSettings(next);
  return {
    ok: true,
    providerLabel: official.providerLabel || official.providerId,
    model: official.model,
    settings: next
  };
}

function cleanProviderProfile(profile: AiProviderProfile): AiProviderProfile {
  const providerId = profile.providerId.trim() || 'custom';
  return {
    ...profile,
    providerId,
    providerLabel: profile.providerLabel.trim() || providerId,
    baseUrl: profile.baseUrl.trim().replace(/\/$/, ''),
    apiKey: profile.apiKey.trim(),
    model: profile.model.trim()
  };
}

function mergeOfficialWallet(settings: AiSettings, wallet: OfficialWalletSnapshot): AiSettings {
  return updateAiProfile(settings, 'official', {
    ...(wallet.accountId ? { accountId: wallet.accountId } : {}),
    ...(wallet.keyPrefix ? { keyPrefix: wallet.keyPrefix } : {}),
    ...(wallet.remainingCredits !== undefined ? { remainingCredits: wallet.remainingCredits } : {}),
    creditsUpdatedAt: wallet.updatedAt
  });
}

async function persistOfficialWallet(wallet: OfficialWalletSnapshot): Promise<void> {
  const current = await storage.getAiSettings();
  await storage.saveAiSettings(mergeOfficialWallet(current, wallet));
}

async function clearAllData(): Promise<RuntimeResponse> {
  await storage.clearAll();
  await chrome.storage.local.remove([
    'appliedJobIds',
    'resumePlanGenerated',
    'resumeDraftsByBucket',
    'resumeDocumentsByBucket'
  ]);
  await chrome.storage.local.set({ captureDebugState: DEFAULT_DEBUG_STATE });

  logger.info({
    module: 'storage',
    action: 'all_data_cleared',
    message: 'Cleared all local runtime data.'
  });

  return {
    ok: true,
    cleared: true
  };
}

async function analyzeJobById(jobId: string): Promise<RuntimeResponse> {
  const profile = await getOrCreateCandidateProfile();
  const settings = await storage.getAiSettings();
  const job = await storage.getJobById(jobId);

  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  // 由模型调用层统一负责超时。这里不能提前结束，否则服务端已经完成的结果
  // 会因为本地落盘逻辑被跳过，造成重开工作台后“结果消失”。
  const analysis = await analyzeJobWithProvider(job, profile, settings, persistOfficialWallet);
  await storage.saveJobAnalysis(analysis);
  // 批量场景下技能洞察可延后；这里仍更新，但不再让它拖垮主路径
  try {
    const jobs = await storage.getJobs();
    const analyses = await storage.getJobAnalyses(profile.id);
    const skillInsight = buildSkillInsight(analyses, jobs, profile.id);
    await storage.saveSkillInsight(skillInsight);
  } catch (error) {
    logger.warn({
      module: 'analysis',
      action: 'skill_insight_update_failed',
      message: 'Saved job analysis but failed to refresh skill insight.',
      meta: { jobId, error: getSafeErrorMessage(error) }
    });
  }

  return {
    ok: true,
    analysis
  };
}

function analyzeJobByIdOnce(jobId: string): Promise<RuntimeResponse> {
  const active = activeJobAnalyses.get(jobId);
  if (active) return active;

  const request = analyzeJobById(jobId).finally(() => {
    if (activeJobAnalyses.get(jobId) === request) {
      activeJobAnalyses.delete(jobId);
    }
  });
  activeJobAnalyses.set(jobId, request);
  return request;
}

async function saveJobAnalysisState(analysis: JobAnalysis): Promise<RuntimeResponse> {
  await storage.saveJobAnalysis(analysis);
  return {
    ok: true,
    analysis
  };
}

async function generateResumeDraftState(bucketId: string, templateId: string | undefined): Promise<RuntimeResponse> {
  const profile = await getOrCreateCandidateProfile();
  const settings = await storage.getAiSettings();
  const jobs = await storage.getJobs();
  const analyses = await storage.getJobAnalysisMap(profile.id);
  const plan = buildResumePlan(jobs, analyses, profile);
  const bucket = plan.buckets.find((item) => item.id === bucketId);

  if (!bucket) {
    throw new Error(`Resume bucket not found: ${bucketId}`);
  }

  const draft = await generateResumeDraftWithProvider(bucket, jobs, profile, settings, {
    templateId: templateId && isResumeTemplateId(templateId) ? templateId : getDefaultResumeTemplateId(),
    onWalletUpdate: persistOfficialWallet
  });

  return {
    ok: true,
    draft
  };
}

async function analyzeUnanalyzedJobs(): Promise<RuntimeResponse> {
  const profile = await getOrCreateCandidateProfile();
  const settings = await storage.getAiSettings();
  const jobs = await storage.getJobs();
  const analysisMap = await storage.getJobAnalysisMap(profile.id);
  const pendingJobs = jobs.filter((job) => {
    const existing = analysisMap[job.id];
    return !existing || existing.promptVersion !== ANALYSIS_PROMPT_VERSION;
  });

  const run: AnalysisRun = {
    id: crypto.randomUUID(),
    profileId: profile.id,
    status: 'running',
    totalJobs: pendingJobs.length,
    completedJobs: 0,
    failedJobs: 0,
    startedAt: new Date().toISOString()
  };

  await storage.saveAnalysisRun(run);

  for (const job of pendingJobs) {
    try {
      const analysis = await analyzeJobWithProvider(job, profile, settings, persistOfficialWallet);
      await storage.saveJobAnalysis(analysis);
      run.completedJobs += 1;
      await storage.saveAnalysisRun(run);
    } catch (error) {
      run.failedJobs += 1;
      logger.error({
        module: 'analysis',
        action: 'batch_job_failed',
        message: 'Failed to analyze one job during batch analysis.',
        meta: {
          jobId: job.id,
          error: getSafeErrorMessage(error)
        }
      });
      await storage.saveAnalysisRun(run);
    }
  }

  run.status = run.completedJobs === 0 && run.failedJobs > 0 ? 'failed' : 'completed';
  run.finishedAt = new Date().toISOString();
  await storage.saveAnalysisRun(run);

  const nextAnalyses = await storage.getJobAnalyses(profile.id);
  const skillInsight = buildSkillInsight(nextAnalyses, jobs, profile.id);
  await storage.saveSkillInsight(skillInsight);

  logger.info({
    module: 'analysis',
    action: 'batch_completed',
    message: 'Completed AI batch analysis for pending jobs.',
    meta: {
      totalJobs: run.totalJobs,
      completedJobs: run.completedJobs,
      failedJobs: run.failedJobs
    }
  });

  return {
    ok: true,
    run
  };
}

async function analyzeSelectedJobs(jobIds: string[]): Promise<RuntimeResponse> {
  const profile = await getOrCreateCandidateProfile();
  const settings = await storage.getAiSettings();
  const jobs = await storage.getJobs();
  const selectedJobs = jobs.filter((job) => jobIds.includes(job.id));

  const run: AnalysisRun = {
    id: crypto.randomUUID(),
    profileId: profile.id,
    status: 'running',
    totalJobs: selectedJobs.length,
    completedJobs: 0,
    failedJobs: 0,
    startedAt: new Date().toISOString()
  };

  await storage.saveAnalysisRun(run);

  for (const job of selectedJobs) {
    try {
      const analysis = await analyzeJobWithProvider(job, profile, settings, persistOfficialWallet);
      await storage.saveJobAnalysis(analysis);
      run.completedJobs += 1;
      await storage.saveAnalysisRun(run);
    } catch (error) {
      run.failedJobs += 1;
      await storage.saveAnalysisRun(run);
      logger.error({
        module: 'analysis',
        action: 'selected_job_failed',
        message: 'Failed to analyze one selected job.',
        meta: {
          jobId: job.id,
          error: getSafeErrorMessage(error)
        }
      });
    }
  }

  run.status = run.completedJobs === 0 && run.failedJobs > 0 ? 'failed' : 'completed';
  run.finishedAt = new Date().toISOString();
  await storage.saveAnalysisRun(run);

  const nextAnalyses = await storage.getJobAnalyses(profile.id);
  const skillInsight = buildSkillInsight(nextAnalyses, jobs, profile.id);
  await storage.saveSkillInsight(skillInsight);

  return {
    ok: true,
    run
  };
}

async function clearJobAnalyses(jobIds: string[]): Promise<RuntimeResponse> {
  const profile = await getOrCreateCandidateProfile();

  await storage.clearJobAnalyses(profile.id, jobIds);

  const jobs = await storage.getJobs();
  const nextAnalyses = await storage.getJobAnalyses(profile.id);
  const skillInsight = buildSkillInsight(nextAnalyses, jobs, profile.id);
  await storage.saveSkillInsight(skillInsight);

  logger.info({
    module: 'analysis',
    action: 'job_analyses_cleared',
    message: 'Cleared analysis results for selected jobs.',
    meta: {
      profileId: profile.id,
      clearedCount: jobIds.length
    }
  });

  return {
    ok: true,
    clearedJobIds: jobIds
  };
}

async function enhanceCandidateProfileState(text: string): Promise<RuntimeResponse> {
  if (!text.trim()) {
    throw new Error('请先输入一段个人描述。');
  }

  const settings = await storage.getAiSettings();
  const current = (await storage.getCandidateProfile()) ?? createDefaultCandidateProfile();
  const profileDraft = await enhanceCandidateProfileText(text, settings, undefined, persistOfficialWallet);
  const nextProfile: CandidateProfile = {
    ...current,
    ...profileDraft,
    id: DEFAULT_PROFILE_ID,
    updatedAt: new Date().toISOString()
  };

  await storage.saveCandidateProfile(nextProfile);

  logger.info({
    module: 'analysis',
    action: 'candidate_profile_enhanced',
    message: 'Enhanced candidate profile from free-form text and retained existing analysis history.',
    meta: {
      profileId: nextProfile.id
    }
  });

  return {
    ok: true,
    profileDraft
  };
}

async function enhanceProfileModuleState(moduleId: ProfileModuleId, text: string): Promise<RuntimeResponse> {
  if (!text.trim()) {
    throw new Error('请先输入当前模块的事实内容。');
  }

  const patch = await enhanceCandidateProfileModule(
    moduleId,
    text,
    await storage.getAiSettings(),
    persistOfficialWallet
  );
  logger.info({
    module: 'profile',
    action: 'module_polished',
    message: 'Polished one candidate profile module without saving it automatically.',
    meta: { moduleId }
  });

  return { ok: true, moduleId, patch };
}

async function getOrCreateCandidateProfile(): Promise<CandidateProfile> {
  const profile = await storage.getCandidateProfile();

  if (profile) {
    return profile;
  }

  const nextProfile = createDefaultCandidateProfile();
  await storage.saveCandidateProfile(nextProfile);
  return nextProfile;
}

async function processObservedCapture(message: Extract<RuntimeRequest, { type: typeof MESSAGE_TYPE.RAW_CAPTURE_OBSERVED }>): Promise<boolean> {
  if (!(await getCaptureEnabled())) {
    logger.debug({
      module: 'capture',
      action: 'capture_disabled',
      message: 'Ignored observed capture because capture is disabled.'
    });
    return false;
  }

  const debugState = await getDebugState();
  const nextRecentObservedUrls = [message.payload.url, ...debugState.recentObservedUrls.filter((url) => url !== message.payload.url)].slice(0, 8);

  await updateDebugState({
    observedCaptureCount: debugState.observedCaptureCount + 1,
    lastObservedUrl: message.payload.url,
    lastObservedSource: message.payload.source,
    lastError: '',
    recentObservedUrls: nextRecentObservedUrls
  });

  const adapter = findPlatformAdapter(message.payload.url, message.payload.responseBody);
  if (!adapter) {
    logger.debug({
      module: 'capture',
      action: 'unmatched_capture_url',
      message: 'Observed a recruitment API response outside current capture candidates.',
      meta: {
        url: message.payload.url,
        source: message.payload.source
      }
    });
    return false;
  }

  const rawCapture = createPlatformRawCapture(adapter.platform, message.payload);
  await storage.saveRawCapture(rawCapture);

  logger.debug({
    module: 'capture',
    action: 'raw_captured',
    message: 'Observed matching network response.',
    meta: {
      platform: rawCapture.platform,
      source: rawCapture.source,
      url: rawCapture.url,
      rawCaptureId: rawCapture.id
    }
  });

  const parsedRecords = parseRawCapture(rawCapture);

  if (parsedRecords.length === 0) {
    logger.debug({
      module: 'parser',
      action: 'candidate_capture_unparsed',
      message: 'Saved a candidate capture but did not recognize it as a job list or detail payload.',
      meta: {
        platform: rawCapture.platform,
        source: rawCapture.source,
        url: rawCapture.url,
        rawCaptureId: rawCapture.id
      }
    });
    return true;
  }

  await storage.saveParsedRecords(parsedRecords);
  await storage.upsertJobs(parsedRecords);
  await updateDebugState({
    parsedRecordCount: debugState.parsedRecordCount + parsedRecords.length
  });

  for (const record of parsedRecords) {
    logger.info({
      module: 'parser',
      action: record.type === 'job_detail' ? 'detail_parsed' : 'summary_parsed',
      message: 'Parsed job record from raw capture.',
      meta: {
        platform: record.platform,
        platformJobId: record.platformJobId,
        rawCaptureId: record.rawCaptureId
      }
    });
  }

  return true;
}

chrome.runtime.onInstalled.addListener(() => {
  logger.info({
    module: 'background',
    action: 'installed',
    message: 'Background service worker initialized.'
  });
});

chrome.action.onClicked.addListener((tab) => {
  void openPersistentPopup(tab.windowId);
});

chrome.windows.onRemoved.addListener((windowId) => {
  void (async () => {
    const storedId = popupWindowId ?? (await readStoredPopupWindowId());
    if (windowId === storedId) {
      await rememberPopupWindowId(undefined);
    }
  })();
});

chrome.runtime.onMessage.addListener((message: RuntimeRequest, _sender, sendResponse) => {
  void (async () => {
    try {
      if (message.type === MESSAGE_TYPE.PING) {
        sendResponse({
          ok: true,
          source: 'background'
        } satisfies RuntimeResponse);
        return;
      }

      if (message.type === MESSAGE_TYPE.GET_RUNTIME_STATE) {
        sendResponse(await getRuntimeState());
        return;
      }

      if (message.type === MESSAGE_TYPE.GET_JOBS) {
        sendResponse(await getJobsState());
        return;
      }

      if (message.type === MESSAGE_TYPE.GET_CANDIDATE_PROFILE) {
        sendResponse(await getCandidateProfileState());
        return;
      }

      if (message.type === MESSAGE_TYPE.GET_AI_SETTINGS) {
        sendResponse(await getAiSettingsState());
        return;
      }

      if (message.type === MESSAGE_TYPE.SAVE_CANDIDATE_PROFILE) {
        sendResponse(await saveCandidateProfileState(message.profile));
        return;
      }

      if (message.type === MESSAGE_TYPE.SAVE_AI_SETTINGS) {
        sendResponse(await saveAiSettingsState(message.settings));
        return;
      }

      if (message.type === MESSAGE_TYPE.TEST_AI_CONNECTION) {
        sendResponse(await testAiConnectionState(message.settings, message.mode));
        return;
      }

      if (message.type === MESSAGE_TYPE.REFRESH_OFFICIAL_WALLET) {
        sendResponse(await refreshOfficialWalletState(message.settings));
        return;
      }

      if (message.type === MESSAGE_TYPE.ENSURE_OFFICIAL_TRIAL) {
        sendResponse(await ensureOfficialTrialState(message.device));
        return;
      }

      if (message.type === MESSAGE_TYPE.ENHANCE_CANDIDATE_PROFILE) {
        sendResponse(await enhanceCandidateProfileState(message.text));
        return;
      }

      if (message.type === MESSAGE_TYPE.ENHANCE_PROFILE_MODULE) {
        sendResponse(await enhanceProfileModuleState(message.moduleId, message.text));
        return;
      }

      if (message.type === MESSAGE_TYPE.ANALYZE_JOB) {
        sendResponse(await analyzeJobByIdOnce(message.jobId));
        return;
      }

      if (message.type === MESSAGE_TYPE.SAVE_JOB_ANALYSIS) {
        sendResponse(await saveJobAnalysisState(message.analysis));
        return;
      }

      if (message.type === MESSAGE_TYPE.ANALYZE_JOBS) {
        sendResponse(await analyzeSelectedJobs(message.jobIds));
        return;
      }

      if (message.type === MESSAGE_TYPE.ANALYZE_UNANALYZED_JOBS) {
        sendResponse(await analyzeUnanalyzedJobs());
        return;
      }

      if (message.type === MESSAGE_TYPE.GENERATE_RESUME_DRAFT) {
        sendResponse(await generateResumeDraftState(message.bucketId, message.templateId));
        return;
      }

      if (message.type === MESSAGE_TYPE.CLEAR_JOB_ANALYSES) {
        sendResponse(await clearJobAnalyses(message.jobIds));
        return;
      }

      if (message.type === MESSAGE_TYPE.CLEAR_ALL_DATA) {
        sendResponse(await clearAllData());
        return;
      }

      if (message.type === MESSAGE_TYPE.RAW_CAPTURE_OBSERVED) {
        const accepted = await processObservedCapture(message);
        sendResponse({
          ok: true,
          accepted
        } satisfies RuntimeResponse);
      }
    } catch (error) {
      logger.error({
        module: 'background',
        action: 'runtime_message_failed',
        message: 'Failed to handle runtime message.',
        meta: {
          error: getSafeErrorMessage(error)
        }
      });

      sendResponse({ ok: false, error: getSafeErrorMessage(error) } satisfies RuntimeResponse);
    }
  })();

  return true;
});

/** 购买页（本地域名）回填官方额度 Key */
chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  void (async () => {
    try {
      if (message?.type === 'JOB_ASSISTANT_GET_OFFICIAL_KEY') {
        const current = await storage.getAiSettings();
        const official = getAiProfile(current, 'official');
        sendResponse(official.apiKey
          ? { ok: true, apiKey: official.apiKey }
          : { ok: false, error: 'OFFICIAL_KEY_NOT_CONFIGURED' });
        return;
      }
      if (!message || message.type !== 'JOB_ASSISTANT_APPLY_OFFICIAL_KEY') {
        sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
        return;
      }
      const current = await storage.getAiSettings();
      const officialProfile = {
        providerId: String(message.providerId || 'official'),
        providerLabel: '求职助手',
        baseUrl: String(message.baseUrl || '').trim(),
        apiKey: String(message.apiKey || '').trim(),
        model: '',
        connectionStatus: 'untested' as const,
        lastTestedAt: '',
        lastTestError: ''
      };
      if (!officialProfile.baseUrl || !officialProfile.apiKey) {
        sendResponse({ ok: false, error: 'INVALID_SETTINGS' });
        return;
      }
      const next = updateAiProfile(current, 'official', officialProfile);
      await storage.saveAiSettings(next);
      if (message.credentialStatus === 'paid') {
        try {
          const wallet = await testAiProviderConnection(activateAiProfile(next, 'official'));
          if (wallet) await storage.saveAiSettings(mergeOfficialWallet(next, wallet));
        } catch {
          // 支付回填先确认凭证落盘，到账查询失败可在设置页再次刷新。
        }
      }
      sendResponse({ ok: true });
    } catch (error) {
      sendResponse({ ok: false, error: getSafeErrorMessage(error) });
    }
  })();
  return true;
});

void storage.initialize().catch((error) => {
  logger.error({
    module: 'storage',
    action: 'initialize_failed',
    message: 'Failed to initialize IndexedDB runtime storage.',
    meta: {
      error: getSafeErrorMessage(error)
    }
  });
  void updateDebugState({
    lastError: getSafeErrorMessage(error)
  });
});
