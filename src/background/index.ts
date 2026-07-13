import { createLogger } from '../logging';
import { MESSAGE_TYPE, type RuntimeRequest, type RuntimeResponse } from '../shared/types/messages';
import type {
  AnalysisRun,
  AiSettings,
  CandidateProfile,
  CandidateProfileDraft,
  ProfileModuleId,
  RuntimeStats
} from '../shared/models/job';
import { getSafeErrorMessage } from '../shared/utils/runtime';
import { createRuntimeStorage } from '../storage';
import { parseRawCapture } from '../parser';
import { createPlatformRawCapture } from '../capture';
import { PLATFORM } from '../shared/utils/jobs';
import { matchesZhilianUrl } from '../adapters/zhilian';
import type { CaptureDebugState } from '../shared/models/job';
import {
  ANALYSIS_PROMPT_VERSION,
  analyzeJobWithProvider,
  buildSkillInsight,
  createDefaultCandidateProfile,
  DEFAULT_PROFILE_ID
} from '../analysis';
import { AI_PROVIDER_CONFIG } from '../shared/config/ai';
import { enhanceCandidateProfileModule, enhanceCandidateProfileText } from '../analysis';
import { buildResumePlan, generateResumeDraftWithProvider, getDefaultResumeTemplateId, isResumeTemplateId } from '../resume';

const logger = createLogger();
const storage = createRuntimeStorage();

const DEFAULT_STATS: RuntimeStats = {
  totalJobs: 0,
  detailJobs: 0,
  missingDetails: 0
};

const DEFAULT_DEBUG_STATE: CaptureDebugState = {
  observedCaptureCount: 0,
  parsedRecordCount: 0,
  lastObservedUrl: '',
  lastObservedSource: '',
  lastError: '',
  recentObservedUrls: []
};

let popupWindowId: number | undefined;
const POPUP_WINDOW_WIDTH = 1120;
const POPUP_WINDOW_HEIGHT = 820;
const POPUP_WINDOW_MIN_WIDTH = 960;
const POPUP_WINDOW_MARGIN = 24;

function openPersistentPopup(anchorWindowId?: number): void {
  if (popupWindowId !== undefined) {
    chrome.windows.update(popupWindowId, { focused: true }, (window) => {
      if (!chrome.runtime.lastError && window) {
        return;
      }

      popupWindowId = undefined;
      openPersistentPopup(anchorWindowId);
    });
    return;
  }

  const createWindow = (bounds: { left?: number; top?: number; width?: number; height?: number } = {}) => {
    chrome.windows.create(
      {
        ...bounds,
        url: chrome.runtime.getURL('popup.html'),
        type: 'popup',
        width: bounds.width ?? POPUP_WINDOW_WIDTH,
        height: bounds.height ?? POPUP_WINDOW_HEIGHT,
        focused: true
      },
      (window) => {
        popupWindowId = window?.id;
      }
    );
  };

  if (anchorWindowId === undefined) {
    createWindow();
    return;
  }

  chrome.windows.get(anchorWindowId, (anchorWindow) => {
    if (chrome.runtime.lastError || !anchorWindow) {
      createWindow();
      return;
    }

    const anchorLeft = anchorWindow.left ?? 0;
    const anchorTop = anchorWindow.top ?? 0;
    const anchorWidth = anchorWindow.width ?? POPUP_WINDOW_WIDTH;
    const anchorHeight = anchorWindow.height ?? POPUP_WINDOW_HEIGHT;
    const workbenchWidth = Math.max(POPUP_WINDOW_MIN_WIDTH, Math.round(anchorWidth * 0.62));
    const workbenchHeight = Math.max(720, anchorHeight - 48);

    createWindow({
      left: Math.max(anchorLeft, Math.round(anchorLeft + anchorWidth - workbenchWidth - POPUP_WINDOW_MARGIN)),
      top: Math.round(anchorTop + POPUP_WINDOW_MARGIN),
      width: workbenchWidth,
      height: workbenchHeight
    });
  });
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
  await storage.clearAnalysisForProfile(nextProfile.id);

  logger.info({
    module: 'analysis',
    action: 'candidate_profile_saved',
    message: 'Saved candidate profile for AI analysis and cleared stale analysis results.',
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
  await storage.saveAiSettings({
    providerId: settings.providerId.trim() || 'custom',
    providerLabel: settings.providerLabel.trim() || settings.providerId.trim() || 'Custom',
    baseUrl: settings.baseUrl.trim().replace(/\/$/, ''),
    apiKey: settings.apiKey.trim(),
    model: settings.model.trim()
  });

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

async function clearAllData(): Promise<RuntimeResponse> {
  await storage.clearAll();
  await chrome.storage.local.set({
    captureDebugState: DEFAULT_DEBUG_STATE
  });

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

  const analysis = await analyzeJobWithProvider(job, profile, settings);
  await storage.saveJobAnalysis(analysis);
  const jobs = await storage.getJobs();
  const analyses = await storage.getJobAnalyses(profile.id);
  const skillInsight = buildSkillInsight(analyses, jobs, profile.id);
  await storage.saveSkillInsight(skillInsight);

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
    templateId: templateId && isResumeTemplateId(templateId) ? templateId : getDefaultResumeTemplateId()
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
      const analysis = await analyzeJobWithProvider(job, profile, settings);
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
      const analysis = await analyzeJobWithProvider(job, profile, settings);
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
  const profileDraft = await enhanceCandidateProfileText(text, settings);
  const nextProfile: CandidateProfile = {
    ...current,
    ...profileDraft,
    id: DEFAULT_PROFILE_ID,
    updatedAt: new Date().toISOString()
  };

  await storage.saveCandidateProfile(nextProfile);
  await storage.clearAnalysisForProfile(nextProfile.id);

  logger.info({
    module: 'analysis',
    action: 'candidate_profile_enhanced',
    message: 'Enhanced candidate profile from free-form text.',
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

  const patch = await enhanceCandidateProfileModule(moduleId, text, await storage.getAiSettings());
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

  if (!matchesZhilianUrl(message.payload.url, message.payload.responseBody)) {
    logger.debug({
      module: 'capture',
      action: 'unmatched_capture_url',
      message: 'Observed a Zhilian API response outside current capture candidates.',
      meta: {
        url: message.payload.url,
        source: message.payload.source
      }
    });
    return false;
  }

  const rawCapture = createPlatformRawCapture(PLATFORM.ZHILIAN, message.payload);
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
  openPersistentPopup(tab.windowId);
});

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === popupWindowId) {
    popupWindowId = undefined;
  }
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

      if (message.type === MESSAGE_TYPE.ENHANCE_CANDIDATE_PROFILE) {
        sendResponse(await enhanceCandidateProfileState(message.text));
        return;
      }

      if (message.type === MESSAGE_TYPE.ENHANCE_PROFILE_MODULE) {
        sendResponse(await enhanceProfileModuleState(message.moduleId, message.text));
        return;
      }

      if (message.type === MESSAGE_TYPE.ANALYZE_JOB) {
        sendResponse(await analyzeJobById(message.jobId));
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

      sendResponse({
        ok: true,
        captureEnabled: true,
        autoHoverEnabled: false,
        stats: DEFAULT_STATS,
        debug: {
          ...DEFAULT_DEBUG_STATE,
          lastError: getSafeErrorMessage(error)
        },
        analysis: {
          analyzedJobs: 0,
          applyCount: 0,
          considerCount: 0,
          skipCount: 0,
          providerLabel: AI_PROVIDER_CONFIG.providerLabel,
          providerConfigured: false,
          profileConfigured: false,
          latestRun: null,
          latestSkillInsight: null
        }
      } satisfies RuntimeResponse);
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
