import { createLogger } from '../logging';
import { hasAiProviderConfig, isOfficialProvider } from '../shared/config/ai';
import type {
  AnalysisConfidence,
  AnalysisRecommendation,
  AiSettings,
  CandidateProfile,
  CandidateProfileModulePatch,
  CandidateProfileDraft,
  Job,
  JobAnalysis,
  LocationFit,
  SalaryFit,
  SkillInsight,
  SkillInsightItem
} from '../shared/models/job';
import type { ProfileModuleId } from '../shared/models/job';
import { getProfileModulePatch } from '../profile';
import {
  buildJobAnalysisContractPrompt,
  buildProfileEnhancementContractPrompt,
  buildProfileEnhancementRepairContractPrompt,
  JOB_ASSISTANT_PROMPT_CONTRACT_VERSION
} from '../shared/ai/job-assistant-ai-contract.generated';
import {
  fetchOfficialWallet,
  requestOfficialCapability,
  type OfficialWalletReporter,
  type OfficialWalletSnapshot
} from '../shared/services/official-api';

const logger = createLogger();

export const DEFAULT_PROFILE_ID = 'default-profile';
export const ANALYSIS_PROMPT_VERSION = JOB_ASSISTANT_PROMPT_CONTRACT_VERSION;
/** 托管模型高峰期可能超过 90 秒；需覆盖服务端完成并回写本地的时间。 */
export const AI_REQUEST_TIMEOUT_MS = 180_000;
export const AI_TEST_TIMEOUT_MS = 12_000;

interface DeepSeekChatResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
  }>;
}

async function createOfficialJobAnalysisRequestId(job: Job, profile: CandidateProfile): Promise<string> {
  const snapshot = JSON.stringify({
    capability: 'job-analysis',
    jobId: job.id,
    jobUpdatedAt: job.lastUpdatedAt,
    profileId: profile.id,
    profileUpdatedAt: profile.updatedAt,
    promptVersion: ANALYSIS_PROMPT_VERSION
  });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(snapshot));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `job-analysis-${hex}`;
}

async function fetchChatCompletions(
  settings: AiSettings,
  body: Record<string, unknown>,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const endpoint = `${settings.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const timeoutError = new Error(
    `请求超时（${Math.round(timeoutMs / 1000)} 秒）。请检查 Base URL、网络或 API 是否可用。`
  );

  // Abort + Promise.race 双保险：部分环境下 fetch 对 abort 响应慢/不响应时仍能超时
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (settings.apiKey) headers.Authorization = `Bearer ${settings.apiKey}`;
  const fetchPromise = fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: controller.signal
  });
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(timeoutError), timeoutMs + 50);
  });

  try {
    return await Promise.race([fetchPromise, timeoutPromise]);
  } catch (cause) {
    if (cause === timeoutError) {
      throw timeoutError;
    }
    if (cause instanceof Error && (cause.name === 'AbortError' || /aborted/i.test(cause.message))) {
      throw timeoutError;
    }
    if (cause instanceof TypeError) {
      throw new Error(`无法连接 API（${endpoint}）。请检查 Base URL 是否正确，以及扩展 host_permissions 是否包含该域名。`);
    }
    throw cause;
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiProviderConnection(settings: AiSettings): Promise<OfficialWalletSnapshot | undefined> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('请先填写供应商、Base URL、模型名称和 API Key。');
  }

  if (isOfficialProvider(settings)) {
    const wallet = await fetchOfficialWallet(settings);
    logger.info({
      module: 'analysis',
      action: 'ai_connection_tested',
      message: 'Tested managed AI service connection.',
      meta: { provider: 'official', model: 'managed' }
    });
    return wallet;
  }

  const response = await fetchChatCompletions(
    settings,
    {
      model: settings.model,
      temperature: 0,
      max_tokens: 32,
      ...getNonThinkingOptions(settings),
      messages: [{ role: 'user', content: '请只回复 OK。' }]
    },
    AI_TEST_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 240);
    throw new Error(`连接失败（${response.status}）${detail ? `：${detail}` : ''}`);
  }

  const payload = (await response.json()) as DeepSeekChatResponse;
  if (!payload.choices?.[0]?.message) {
    throw new Error('连接成功，但接口没有返回有效的模型消息。');
  }

  logger.info({
    module: 'analysis',
    action: 'ai_connection_tested',
    message: 'Tested AI provider connection.',
    meta: { provider: settings.providerId, model: settings.model }
  });
}

interface NormalizedAnalysisPayload {
  scoreOverall: number;
  recommendation: AnalysisRecommendation;
  roleType: string;
  matchedSkills: string[];
  missingSkills: string[];
  hardStops: string[];
  softGaps: string[];
  strengths: string[];
  risks: string[];
  salaryFit: SalaryFit;
  locationFit: LocationFit;
  summary: string;
  nextAction: string;
  confidence: AnalysisConfidence;
}

export async function analyzeJobWithProvider(
  job: Job,
  profile: CandidateProfile,
  settings: AiSettings,
  onWalletUpdate?: OfficialWalletReporter
): Promise<JobAnalysis> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('请先在 API 设置中配置供应商、Base URL、模型名称和 API Key。');
  }

  let result: unknown;
  if (isOfficialProvider(settings)) {
    const requestId = await createOfficialJobAnalysisRequestId(job, profile);
    result = await requestOfficialCapability(
      settings,
      'job-analysis',
      { job, profile },
      { timeoutMs: AI_REQUEST_TIMEOUT_MS, requestId, onWalletUpdate }
    );
  } else {
    const prompt = buildJobAnalysisContractPrompt({ job, profile });
    const response = await fetchChatCompletions(
      settings,
      {
        model: settings.model,
        temperature: prompt.temperature,
        ...getNonThinkingOptions(settings),
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user }
        ]
      },
      AI_REQUEST_TIMEOUT_MS
    );
    if (!response.ok) {
      const message = (await response.text()).slice(0, 240);
      throw new Error(`AI 请求失败（${response.status}）${message ? `：${message}` : ''}`);
    }
    const payload = (await response.json()) as DeepSeekChatResponse;
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI provider returned an empty completion.');
    result = extractJsonObject(content);
  }

  const normalized = normalizeAnalysisPayload(result);

  logger.info({
    module: 'analysis',
    action: 'job_analyzed',
    message: 'Analyzed one job with AI provider.',
    meta: {
      provider: settings.providerId,
      model: isOfficialProvider(settings) ? 'managed' : settings.model,
      jobId: job.id
    }
  });

  return {
    id: createJobAnalysisId(job.id, profile.id, ANALYSIS_PROMPT_VERSION),
    jobId: job.id,
    profileId: profile.id,
    provider: settings.providerId,
    model: isOfficialProvider(settings) ? 'managed' : settings.model,
    promptVersion: ANALYSIS_PROMPT_VERSION,
    analyzedAt: new Date().toISOString(),
    ...normalized
  };
}

export async function enhanceCandidateProfileText(
  text: string,
  settings: AiSettings,
  moduleId?: ProfileModuleId,
  onWalletUpdate?: OfficialWalletReporter
): Promise<CandidateProfileDraft> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('请先在 API 设置中配置供应商、Base URL、模型名称和 API Key。');
  }

  if (isOfficialProvider(settings)) {
    const result = await requestOfficialCapability(
      settings,
      'profile-enhancement',
      { text, ...(moduleId ? { moduleId } : {}) },
      { timeoutMs: AI_REQUEST_TIMEOUT_MS, onWalletUpdate }
    );
    return normalizeProfileDraft(result);
  }

  const requestProfile = async (repair = false) => {
    const basePrompt = buildProfileEnhancementContractPrompt({ text, ...(moduleId ? { moduleId } : {}) });
    const prompt = repair ? buildProfileEnhancementRepairContractPrompt(basePrompt) : basePrompt;
    const response = await fetchChatCompletions(
      settings,
      {
        model: settings.model,
        temperature: prompt.temperature,
        ...getNonThinkingOptions(settings),
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user }
        ]
      },
      AI_REQUEST_TIMEOUT_MS
    );
    if (!response.ok) {
      const message = (await response.text()).slice(0, 240);
      throw new Error(`AI 请求失败（${response.status}）${message ? `：${message}` : ''}`);
    }
    const payload = (await response.json()) as DeepSeekChatResponse;
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI provider returned an empty completion.');
    return normalizeProfileDraft(extractJsonObject(content));
  };

  let draft = await requestProfile();
  if (moduleId && !hasUsableProfileModule(draft, moduleId)) {
    draft = await requestProfile(true);
  }
  return draft;
}

export async function enhanceCandidateProfileModule(
  moduleId: ProfileModuleId,
  text: string,
  settings: AiSettings,
  onWalletUpdate?: OfficialWalletReporter
): Promise<CandidateProfileModulePatch> {
  const draft = await enhanceCandidateProfileText(
    text,
    settings,
    moduleId,
    onWalletUpdate
  );

  return getProfileModulePatch(draft, moduleId);
}

export function buildSkillInsight(jobAnalyses: JobAnalysis[], jobs: Job[], profileId: string): SkillInsight {
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const requiredSkillsCounter = new Map<string, number>();
  const missingSkillsCounter = new Map<string, number>();

  for (const analysis of jobAnalyses) {
    const job = jobById.get(analysis.jobId);

    for (const skill of normalizeSkillList(job?.skills ?? [])) {
      requiredSkillsCounter.set(skill, (requiredSkillsCounter.get(skill) ?? 0) + 1);
    }

    for (const skill of normalizeSkillList(analysis.missingSkills)) {
      missingSkillsCounter.set(skill, (missingSkillsCounter.get(skill) ?? 0) + 1);
    }
  }

  const jobCount = Math.max(jobAnalyses.length, 1);
  const topRequiredSkills = mapCounterToItems(requiredSkillsCounter, jobCount);
  const topMissingSkills = mapCounterToItems(missingSkillsCounter, jobCount);

  return {
    id: `${profileId}:${new Date().toISOString()}`,
    profileId,
    jobCount: jobAnalyses.length,
    generatedAt: new Date().toISOString(),
    topRequiredSkills,
    topMissingSkills,
    recommendedFocus: topMissingSkills.slice(0, 5).map((item) => item.skill)
  };
}

export function createDefaultCandidateProfile(): CandidateProfile {
  const now = new Date().toISOString();

  return {
    id: DEFAULT_PROFILE_ID,
    age: '',
    phone: '',
    email: '',
    currentCity: '',
    targetRoles: [],
    targetCities: [],
    remotePreference: 'any',
    skills: [],
    strengths: [],
    workExperiences: [],
    projectExperiences: [],
    educationExperiences: [],
    avoidKeywords: [],
    resumeSummary: '',
    createdAt: now,
    updatedAt: now
  };
}

export function createJobAnalysisId(jobId: string, profileId: string, promptVersion: string): string {
  return `${jobId}:${profileId}:${promptVersion}`;
}

export function extractJsonObject(content: string): unknown {
  const fencedMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fencedMatch ? fencedMatch[1] : content;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');

  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI response did not contain a JSON object.');
  }

  return JSON.parse(source.slice(start, end + 1));
}

function getNonThinkingOptions(settings: AiSettings): Record<string, unknown> {
  if (settings.providerId === 'deepseek' || settings.baseUrl.includes('api.deepseek.com')) {
    return { thinking: { type: 'disabled' } };
  }
  if (settings.providerId === 'bailian' || settings.baseUrl.includes('dashscope.aliyuncs.com')) {
    return { enable_thinking: false };
  }
  return {};
}

function hasUsableProfileModule(draft: CandidateProfileDraft, moduleId: ProfileModuleId): boolean {
  const patch = getProfileModulePatch(draft, moduleId);
  return Object.values(patch).some((value) => (
    Array.isArray(value)
      ? value.some((item) => typeof item === 'string' && item.trim())
      : typeof value === 'string' && value.trim()
  ));
}

function normalizeAnalysisPayload(payload: unknown): NormalizedAnalysisPayload {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI JSON payload is not a valid object.');
  }

  const source = payload as Record<string, unknown>;

  return {
    scoreOverall: normalizeScore(source.scoreOverall),
    recommendation: normalizeRecommendation(source.recommendation),
    roleType: normalizeText(source.roleType, '未分类职位'),
    matchedSkills: normalizeSkillList(source.matchedSkills),
    missingSkills: normalizeSkillList(source.missingSkills),
    hardStops: normalizeSkillList(source.hardStops),
    softGaps: normalizeSkillList(source.softGaps),
    strengths: normalizeSkillList(source.strengths),
    risks: normalizeSkillList(source.risks),
    salaryFit: normalizeSalaryFit(source.salaryFit),
    locationFit: normalizeLocationFit(source.locationFit),
    summary: normalizeText(source.summary, '模型没有返回分析摘要。'),
    nextAction: normalizeText(source.nextAction, '先补全职位详情，再重新分析。'),
    confidence: normalizeConfidence(source.confidence)
  };
}

function normalizeScore(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numeric)) {
    return 0;
  }

  return Math.max(0, Math.min(5, Math.round(numeric * 10) / 10));
}

function normalizeRecommendation(value: unknown): AnalysisRecommendation {
  return value === 'apply' || value === 'consider' || value === 'skip' ? value : 'consider';
}

function normalizeSalaryFit(value: unknown): SalaryFit {
  return value === 'low' || value === 'ok' || value === 'good' || value === 'unknown'
    ? value
    : 'unknown';
}

function normalizeLocationFit(value: unknown): LocationFit {
  return value === 'match' ||
    value === 'acceptable' ||
    value === 'mismatch' ||
    value === 'unknown'
    ? value
    : 'unknown';
}

function normalizeConfidence(value: unknown): AnalysisConfidence {
  return value === 'low' || value === 'medium' || value === 'high' ? value : 'medium';
}

function normalizeText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function normalizeOptionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function normalizeSkillList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();

  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => {
      if (!item) {
        return false;
      }

      const normalized = item.toLowerCase();

      if (seen.has(normalized)) {
        return false;
      }

      seen.add(normalized);
      return true;
    });
}

function mapCounterToItems(counter: Map<string, number>, jobCount: number): SkillInsightItem[] {
  return [...counter.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 8)
    .map(([skill, count]) => ({
      skill,
      count,
      percentage: Math.round((count / jobCount) * 1000) / 10
    }));
}

function normalizeProfileDraft(payload: unknown): CandidateProfileDraft {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI JSON payload is not a valid profile object.');
  }

  const source = payload as Record<string, unknown>;

  return {
    name: normalizeOptionalText(source.name),
    profilePhotoDataUrl: normalizeOptionalText(source.profilePhotoDataUrl),
    age: normalizeOptionalText(source.age),
    phone: normalizeOptionalText(source.phone),
    email: normalizeOptionalText(source.email),
    currentCity: normalizeOptionalText(source.currentCity),
    targetRoles: normalizeSkillList(source.targetRoles),
    targetCities: normalizeSkillList(source.targetCities),
    remotePreference: normalizeProfileRemotePreference(source.remotePreference),
    salaryExpectation: normalizeOptionalText(source.salaryExpectation),
    skills: normalizeSkillList(source.skills),
    strengths: normalizeSkillList(source.strengths),
    workExperiences: normalizeProfileExperienceList(source.workExperiences, true),
    projectExperiences: normalizeProfileExperienceList(source.projectExperiences, true),
    educationExperiences: normalizeProfileExperienceList(source.educationExperiences, false),
    avoidKeywords: normalizeSkillList(source.avoidKeywords),
    resumeSummary: normalizeText(source.resumeSummary, '')
  };
}

function normalizeProfileExperienceList(value: unknown, combineEntries: boolean): string[] {
  if (!Array.isArray(value)) return [];
  const entries = value.flatMap((item) => {
    if (typeof item === 'string' && item.trim()) return [item.trim()];
    if (
      item
      && typeof item === 'object'
      && !Array.isArray(item)
      && typeof (item as Record<string, unknown>).content === 'string'
    ) {
      const content = ((item as Record<string, unknown>).content as string).trim();
      return content ? [content] : [];
    }
    return [];
  });
  if (!combineEntries || entries.length === 0) return entries;
  return [entries.join('\n\n')];
}

function normalizeProfileRemotePreference(value: unknown): CandidateProfile['remotePreference'] {
  return value === 'remote' || value === 'hybrid' || value === 'onsite' || value === 'any'
    ? value
    : 'any';
}
