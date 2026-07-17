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

const logger = createLogger();

export const DEFAULT_PROFILE_ID = 'default-profile';
export const ANALYSIS_PROMPT_VERSION = 'v0.2.0-deepseek-json-1';
/** 真实托管模型通常需要几十秒，仍保留上限避免异常请求永久挂起。 */
export const AI_REQUEST_TIMEOUT_MS = 90_000;
export const AI_TEST_TIMEOUT_MS = 12_000;

interface DeepSeekChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

interface OfficialCapabilityResponse {
  result?: unknown;
  error?: string;
}

async function fetchOfficialCapability(
  settings: AiSettings,
  capability: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  requestId: string = crypto.randomUUID()
): Promise<OfficialCapabilityResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${settings.baseUrl.replace(/\/$/, '')}/${capability}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`,
        'X-Request-Id': requestId
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => ({})) as OfficialCapabilityResponse;
    if (!response.ok) throw new Error(payload.error || `官方服务请求失败（${response.status}）`);
    if (!payload.result) throw new Error('官方服务没有返回业务结果。');
    return payload;
  } catch (cause) {
    if (cause instanceof Error && (cause.name === 'AbortError' || /aborted/i.test(cause.message))) {
      throw new Error(`请求超时（${Math.round(timeoutMs / 1000)} 秒）。请稍后重试。`);
    }
    throw cause;
  } finally {
    clearTimeout(timer);
  }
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
  const fetchPromise = fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`
    },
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

export async function testAiProviderConnection(settings: AiSettings): Promise<void> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('请先填写供应商、Base URL、模型名称和 API Key。');
  }

  if (isOfficialProvider(settings)) {
    const response = await fetch(`${settings.baseUrl.replace(/\/$/, '')}/wallet`, {
      headers: { Authorization: `Bearer ${settings.apiKey}` }
    });
    if (!response.ok) throw new Error(`连接失败（${response.status}）`);
    logger.info({
      module: 'analysis',
      action: 'ai_connection_tested',
      message: 'Tested managed AI service connection.',
      meta: { provider: 'official', model: 'managed' }
    });
    return;
  }

  const response = await fetchChatCompletions(
    settings,
    {
      model: settings.model,
      temperature: 0,
      max_tokens: 8,
      messages: [{ role: 'user', content: '请只回复 OK。' }]
    },
    AI_TEST_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 240);
    throw new Error(`连接失败（${response.status}）${detail ? `：${detail}` : ''}`);
  }

  const payload = (await response.json()) as DeepSeekChatResponse;
  if (!payload.choices?.[0]?.message?.content) {
    throw new Error('连接成功，但模型没有返回内容。');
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
  settings: AiSettings
): Promise<JobAnalysis> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('请先在 API 设置中配置供应商、Base URL、模型名称和 API Key。');
  }

  let result: unknown;
  if (isOfficialProvider(settings)) {
    const requestId = await createOfficialJobAnalysisRequestId(job, profile);
    result = (await fetchOfficialCapability(
      settings,
      'job-analysis',
      { job, profile },
      AI_REQUEST_TIMEOUT_MS,
      requestId
    )).result;
  } else {
    const response = await fetchChatCompletions(
      settings,
      {
        model: settings.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildSystemPrompt() },
          { role: 'user', content: buildUserPrompt(job, profile) }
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
  moduleId?: ProfileModuleId
): Promise<CandidateProfileDraft> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('请先在 API 设置中配置供应商、Base URL、模型名称和 API Key。');
  }

  if (isOfficialProvider(settings)) {
    const payload = await fetchOfficialCapability(
      settings,
      'profile-enhancement',
      { text, ...(moduleId ? { moduleId } : {}) },
      AI_REQUEST_TIMEOUT_MS
    );
    return normalizeProfileDraft(payload.result);
  }

  const response = await fetchChatCompletions(
    settings,
    {
      model: settings.model,
      temperature: 0.2,
      response_format: {
        type: 'json_object'
      },
      messages: [
        {
          role: 'system',
          content: [
            '你是一个求职画像拆解助手。',
            '你会把用户的一大段自我描述，拆成结构化的求职画像 JSON。',
            '不能编造经历。',
            '不确定的信息保持空字符串或空数组。',
            'remotePreference 只能是 remote、hybrid、onsite、any。',
            '输出字段必须严格包含：name,profilePhotoDataUrl,age,phone,email,currentCity,targetRoles,targetCities,remotePreference,salaryExpectation,skills,strengths,workExperiences,projectExperiences,educationExperiences,avoidKeywords,resumeSummary。'
          ].join('\n')
        },
        {
          role: 'user',
          content: [
            '请把下面这段自我描述拆成求职画像，直接返回 JSON：',
            text,
            '',
            '示例格式：',
            '{"name":"","profilePhotoDataUrl":"","age":"","phone":"","email":"","currentCity":"","targetRoles":[],"targetCities":[],"remotePreference":"any","salaryExpectation":"","skills":[],"strengths":[],"workExperiences":[],"projectExperiences":[],"educationExperiences":[],"avoidKeywords":[],"resumeSummary":""}'
          ].join('\n')
        }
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

  if (!content) {
    throw new Error('AI provider returned an empty completion.');
  }

  return normalizeProfileDraft(extractJsonObject(content));
}

export async function enhanceCandidateProfileModule(
  moduleId: ProfileModuleId,
  text: string,
  settings: AiSettings
): Promise<CandidateProfileModulePatch> {
  const draft = await enhanceCandidateProfileText(
    `请只处理画像模块 ${moduleId}。以下是用户提供的事实，请在不编造任何事实的前提下进行结构化和语言润色：\n${text}`,
    settings,
    moduleId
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

function buildSystemPrompt(): string {
  return [
    '你是一个职位分析助手。',
    '你的任务是根据用户画像和职位数据，输出一个严格可解析的 JSON 对象。',
    '你绝对不能编造用户经历，也不能返回代码块之外的解释。',
    '如果职位信息不足，要降低 confidence，并把风险写入 risks。',
    'scoreOverall 范围必须是 0 到 5，可带一位小数。',
    'recommendation 只能是 apply、consider、skip。',
    'salaryFit 只能是 low、ok、good、unknown。',
    'locationFit 只能是 match、acceptable、mismatch、unknown。',
    'confidence 只能是 low、medium、high。',
    'matchedSkills、missingSkills、hardStops、softGaps、strengths、risks 必须是字符串数组。'
  ].join('\n');
}

function buildUserPrompt(job: Job, profile: CandidateProfile): string {
  const safeJob = {
    title: job.title,
    company: job.company,
    salary: job.salary,
    city: job.city,
    district: job.district,
    education: job.education,
    experience: job.experience,
    employmentType: job.employmentType || '',
    jobType: job.jobType || '',
    skills: job.skills,
    welfare: job.welfare,
    description: job.description,
    industry: job.industry || '',
    companySize: job.companySize || '',
    detailCaptured: job.detailCaptured
  };

  const safeProfile = {
    targetRoles: profile.targetRoles,
    targetCities: profile.targetCities,
    remotePreference: profile.remotePreference,
    salaryExpectation: profile.salaryExpectation || '',
    skills: profile.skills,
    strengths: profile.strengths,
    avoidKeywords: profile.avoidKeywords,
    resumeSummary: profile.resumeSummary
  };

  return [
    '请基于下面的职位和用户画像进行判断。',
    '重点回答：值不值得投、为什么、缺什么、下一步怎么准备。',
    '只返回 JSON 对象，不要返回任何解释文字。',
    '',
    `用户画像: ${JSON.stringify(safeProfile, null, 2)}`,
    '',
    `职位数据: ${JSON.stringify(safeJob, null, 2)}`,
    '',
    'JSON 字段必须严格包含：',
    '{"scoreOverall":4.2,"recommendation":"apply","roleType":"AI 产品经理","matchedSkills":[],"missingSkills":[],"hardStops":[],"softGaps":[],"strengths":[],"risks":[],"salaryFit":"ok","locationFit":"acceptable","summary":"...","nextAction":"...","confidence":"medium"}'
  ].join('\n');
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
    workExperiences: normalizeSkillList(source.workExperiences),
    projectExperiences: normalizeSkillList(source.projectExperiences),
    educationExperiences: normalizeSkillList(source.educationExperiences),
    avoidKeywords: normalizeSkillList(source.avoidKeywords),
    resumeSummary: normalizeText(source.resumeSummary, '')
  };
}

function normalizeProfileRemotePreference(value: unknown): CandidateProfile['remotePreference'] {
  return value === 'remote' || value === 'hybrid' || value === 'onsite' || value === 'any'
    ? value
    : 'any';
}
