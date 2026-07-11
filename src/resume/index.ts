import { extractJsonObject } from '../analysis';
import { hasAiProviderConfig } from '../shared/config/ai';
import type {
  AiSettings,
  CandidateProfile,
  Job,
  JobAnalysis,
  ResumeDraft,
  ResumeDraftExperience,
  ResumeDraftSection,
  ResumeDraftSectionItem,
  ResumeDraftSectionKind,
  ResumeDraftSkillGroup
} from '../shared/models/job';
import {
  buildResumeHtmlDocumentFromSheet,
  getDefaultResumeTemplateId,
  getResumeTemplateContentBudget,
  getResumeTemplateContentGuide,
  isResumeTemplateId,
  listResumeTemplates,
  renderResumeTemplate,
  type ResumeTemplateContentBudget,
  type ResumeTemplateId
} from './templates';

export type ResumeStrategyKind = 'batch' | 'custom' | 'skip';
export type ResumeImageFormat = 'png';
export type { ResumeTemplateId, ResumeTemplate } from './templates';
export { getDefaultResumeTemplateId, isResumeTemplateId, listResumeTemplates };

export interface ResumeBucket {
  id: string;
  name: string;
  functionArea: string;
  roleFamily: string;
  specialization?: string;
  jobIds: string[];
  sharedKeywords: string[];
  resumeAngle: string;
  evidenceSummary: string;
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeStrategy {
  jobId: string;
  bucketId?: string;
  strategy: ResumeStrategyKind;
  bucketConfidence: number;
  customPriority: number;
  customizationLift: number;
  customizationCost: number;
  riskPenalty: number;
  reason: string;
  suggestedResumeAngle: string;
}

export interface ResumePlan {
  buckets: ResumeBucket[];
  strategies: ResumeStrategy[];
  customStrategies: ResumeStrategy[];
  batchJobCount: number;
}

interface BucketDraft {
  id: string;
  roleFamily: string;
  jobs: Job[];
  analyses: JobAnalysis[];
  keywords: Map<string, number>;
}

export const RESUME_DRAFT_PROMPT_VERSION = 'v0.3.0-resume-draft-json-1';
export const RESUME_ONE_PAGE_LIMITS = {
  summaryMaxChars: 150,
  sectionsMax: 6,
  sectionContentMaxChars: 150,
  sectionBulletsMax: 4,
  sectionItemsMax: 3,
  sectionTagsMax: 12,
  skillGroupsMax: 3,
  skillsPerGroupMax: 6,
  workExperienceMax: 3,
  projectExperienceMax: 3,
  bulletsPerExperienceMax: 4,
  bulletMaxChars: 70,
  educationMax: 3,
  keywordsMax: 12
} as const;

export interface ResumeRenderOptions {
  templateId?: ResumeTemplateId;
}

export interface ResumeDraftGenerateOptions {
  templateId?: ResumeTemplateId;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export interface ResumeViewModel {
  candidateName: string;
  candidatePhotoDataUrl?: string;
  title: string;
  personalInfo: string[];
  sections: ResumeDraftSection[];
  summary: string;
  skillGroups: ResumeDraftSkillGroup[];
  workExperiences: ResumeDraftExperience[];
  projectExperiences: ResumeDraftExperience[];
  educationExperiences: string[];
  keywords: string[];
}

export function buildResumePlan(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  profile: CandidateProfile | null
): ResumePlan {
  if (!profile) {
    return {
      buckets: [],
      strategies: [],
      customStrategies: [],
      batchJobCount: 0
    };
  }

  const analyzedJobs = jobs
    .map((job) => ({
      job,
      analysis: analyses[job.id]
    }))
    .filter((item): item is { job: Job; analysis: JobAnalysis } => Boolean(item.analysis));

  const draftById = new Map<string, BucketDraft>();

  for (const { job, analysis } of analyzedJobs) {
    if (analysis.recommendation === 'skip') {
      continue;
    }

    const roleFamily = normalizeRoleFamily(analysis.roleType || job.title);
    const id = createBucketId(roleFamily);
    const draft =
      draftById.get(id) ??
      ({
        id,
        roleFamily,
        jobs: [],
        analyses: [],
        keywords: new Map<string, number>()
      } satisfies BucketDraft);

    draft.jobs.push(job);
    draft.analyses.push(analysis);
    for (const keyword of extractKeywords(job, analysis, profile)) {
      draft.keywords.set(keyword, (draft.keywords.get(keyword) ?? 0) + 1);
    }
    draftById.set(id, draft);
  }

  const now = new Date().toISOString();
  const buckets = [...draftById.values()]
    .map((draft) => createBucketFromDraft(draft, now))
    .sort((left, right) => right.jobIds.length - left.jobIds.length || right.confidence - left.confidence);
  const bucketMap = new Map(buckets.map((bucket) => [bucket.id, bucket]));
  const strategies = analyzedJobs.map(({ job, analysis }) => {
    const roleFamily = normalizeRoleFamily(analysis.roleType || job.title);
    const bucketId = analysis.recommendation === 'skip' ? undefined : createBucketId(roleFamily);
    const bucket = bucketId ? bucketMap.get(bucketId) : undefined;
    return createStrategy(job, analysis, profile, bucket);
  });
  const customStrategies = strategies
    .filter((strategy) => strategy.strategy === 'custom')
    .sort((left, right) => right.customPriority - left.customPriority);

  return {
    buckets,
    strategies,
    customStrategies,
    batchJobCount: strategies.filter((strategy) => strategy.strategy === 'batch').length
  };
}

export async function generateResumeDraftWithProvider(
  bucket: ResumeBucket,
  jobs: Job[],
  profile: CandidateProfile,
  settings: AiSettings,
  options: ResumeDraftGenerateOptions = {}
): Promise<ResumeDraft> {
  if (!hasAiProviderConfig(settings)) {
    throw new Error('AI provider is not configured.');
  }

  const templateId = options.templateId ?? getDefaultResumeTemplateId();
  const contentGuide = getResumeTemplateContentGuide(templateId);
  const bucketJobs = jobs.filter((job) => bucket.jobIds.includes(job.id)).slice(0, 8);
  const response = await fetch(`${settings.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.35,
      response_format: {
        type: 'json_object'
      },
      messages: [
        {
          role: 'system',
          content: buildResumeDraftSystemPrompt()
        },
        {
          role: 'user',
          content: buildResumeDraftUserPrompt(bucket, bucketJobs, profile, contentGuide)
        }
      ]
    })
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`AI provider request failed: ${response.status} ${message}`);
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error('AI provider returned an empty resume draft.');
  }

  const normalized = normalizeResumeDraftPayload(extractJsonObject(content), bucket, contentGuide.contentBudget);
  const now = new Date().toISOString();

  const draft: ResumeDraft = {
    id: `${profile.id}:${bucket.id}:${RESUME_DRAFT_PROMPT_VERSION}:${now}`,
    profileId: profile.id,
    bucketId: bucket.id,
    generatedAt: now,
    provider: settings.providerId,
    model: settings.model,
    promptVersion: `${RESUME_DRAFT_PROMPT_VERSION}:${templateId}`,
    ...normalized
  };

  assertResumeDraftReady(draft, bucket.id);
  return draft;
}

export function isResumeDraftReady(draft: ResumeDraft | undefined, bucketId?: string): draft is ResumeDraft {
  if (!draft) {
    return false;
  }

  if (bucketId && draft.bucketId !== bucketId) {
    return false;
  }

  return (
    Boolean(draft.title.trim()) &&
    normalizeSectionList(draft.sections).some(sectionHasContent)
  );
}

export function buildResumeHtml(
  bucket: ResumeBucket,
  jobs: Job[],
  profile: CandidateProfile,
  draft?: ResumeDraft,
  options: ResumeRenderOptions = {}
): string {
  const view = createResumeViewModel(bucket, jobs, profile, draft, options);
  return renderResumeTemplate(options.templateId ?? getDefaultResumeTemplateId(), view);
}

export function buildResumeHtmlDocument(
  bucket: ResumeBucket,
  jobs: Job[],
  profile: CandidateProfile,
  draft?: ResumeDraft,
  options: ResumeRenderOptions = {}
): string {
  return buildResumeHtmlDocumentFromSheet(buildResumeHtml(bucket, jobs, profile, draft, options), bucket.name);
}

export function createResumeFilename(bucket: ResumeBucket, format: ResumeImageFormat): string {
  return `${sanitizeFilename(bucket.name)}-resume.${format}`;
}

export function createResumeHtmlFilename(bucket: ResumeBucket): string {
  return `${sanitizeFilename(bucket.name)}-resume.html`;
}

function buildResumeDraftSystemPrompt(): string {
  return [
    '你是一个专业中文简历撰写顾问，熟悉 HR 初筛和 ATS 关键词匹配。',
    '你的任务是根据用户选择的简历模板、用户画像、简历桶和目标职位，生成一份结构化简历草稿 JSON，除姓名、照片和基础联系方式外，简历正文内容全部由你输出。',
    '可以基于用户已有经历做适当包装和语言美化，让表达更职业、更像正式简历。',
    '禁止编造不存在的公司、学历、证书、项目、任职时间、量化结果或工作成果。',
    '如果用户没有提供足够事实，使用保守措辞，例如“参与”“协助”“熟悉”，不要硬写“主导”“提升 30%”。',
    '输出只允许是 JSON 对象，不要解释，不要 Markdown，不要代码块。',
    '必须优先输出 sections。sections 的栏目标题、顺序和内容形态要根据模板说明生成，不要固定使用“个人摘要、工作经历、项目经历、技能关键词”。',
    'sections[].kind 只能是 paragraph、list、experience、tags。paragraph 用 content；list 用 bullets；experience 用 items，每个 item 可包含 title、subtitle、text、bullets、tags；tags 用 tags。',
    'title 是页眉职位标题，sections 是真正渲染到简历里的正文。',
    '不要在简历正文里列出目标公司、目标岗位清单、求职城市或薪资期望；这些只作为你改写内容时的参考。',
    '不要把经历标题反复写成“能力亮点”；标题要像“第三方检测行业项目协调经历”“AI 与 macOS 工具项目经历”。',
    '内容不能太空：experience 类栏目每个 item 优先输出 2-3 条 bullet；list 类栏目输出 3-4 条 bullet；tags 类栏目输出 8-12 个关键词。',
    '每个 bullet 尽量一句话，突出动作、场景、工具和可验证能力。',
    '教育经历只能使用用户画像里明确提供的学校、学历、专业、证书。禁止输出“本科（相关专业）”“某某大学”“相关专业”“待补充”等占位内容；信息不足就返回空数组。',
    `必须遵守单页中文简历长度。模板会额外给出精确预算；如果信息太多，你必须主动删减低优先级内容，不要侥幸输出超长 JSON。`
  ].join('\n');
}

function buildResumeDraftUserPrompt(
  bucket: ResumeBucket,
  bucketJobs: Job[],
  profile: CandidateProfile,
  contentGuide: ReturnType<typeof getResumeTemplateContentGuide>
): string {
  const safeProfile = {
    name: profile.name || '',
    age: profile.age || '',
    phone: profile.phone || '',
    email: profile.email || '',
    currentCity: profile.currentCity || '',
    targetRoles: profile.targetRoles,
    targetCities: profile.targetCities,
    remotePreference: profile.remotePreference,
    salaryExpectation: profile.salaryExpectation || '',
    skills: profile.skills,
    strengths: profile.strengths,
    workExperiences: profile.workExperiences,
    projectExperiences: profile.projectExperiences,
    educationExperiences: profile.educationExperiences,
    avoidKeywords: profile.avoidKeywords,
    resumeSummary: profile.resumeSummary
  };
  const safeBucket = {
    name: bucket.name,
    roleFamily: bucket.roleFamily,
    functionArea: bucket.functionArea,
    sharedKeywords: bucket.sharedKeywords,
    resumeAngle: bucket.resumeAngle,
    evidenceSummary: bucket.evidenceSummary
  };
  const safeJobs = bucketJobs.map((job) => ({
    title: job.title,
    company: job.company,
    salary: job.salary,
    city: job.city,
    education: job.education,
    experience: job.experience,
    skills: job.skills,
    description: job.description.slice(0, 1600),
    url: job.url
  }));

  return [
    '请为这个简历桶生成一份可直接渲染为中文简历的结构化草稿。',
    '重点：这不是营销文案，是给 HR 初筛看的简历内容。',
    '允许适当包装语美化，但只能改写和强化用户已经提供的事实，不能新增事实。',
    '如果目标职位关键词和用户经历有关联，请把关键词自然放进 sections 的正文、bullet 或 tags。',
    '不要输出目标职位列表，不要把公司名称和薪资列表写进简历正文。',
    '请严格参考“模板内容规划”和“示例 JSON”的栏目结构，但内容必须根据当前用户和职位重写，不要照抄示例。',
    '',
    `模板内容规划: ${JSON.stringify(
      {
        templateName: contentGuide.templateName,
        writingStyle: contentGuide.writingStyle,
        contentBudget: contentGuide.contentBudget,
        sectionPlan: contentGuide.sectionPlan
      },
      null,
      2
    )}`,
    '',
    `示例 JSON: ${JSON.stringify(contentGuide.exampleDraft, null, 2)}`,
    '',
    `用户画像: ${JSON.stringify(safeProfile, null, 2)}`,
    '',
    `简历桶: ${JSON.stringify(safeBucket, null, 2)}`,
    '',
    `目标职位: ${JSON.stringify(safeJobs, null, 2)}`,
    '',
    'JSON 字段必须严格包含：',
    JSON.stringify(
      {
        title: '面向目标岗位的简历标题',
        sections: [
          {
            title: '根据模板规划生成，不要固定叫个人摘要',
            kind: 'paragraph',
            content: '一段正文'
          },
          {
            title: '根据模板规划生成',
            kind: 'experience',
            items: [{ title: '经历或项目标题', subtitle: '可为空', bullets: ['每条最多 70 字'] }]
          },
          {
            title: '根据模板规划生成',
            kind: 'tags',
            tags: ['关键词']
          }
        ],
        summary: '可与第一个 paragraph 栏目一致，用于兼容旧版本',
        skillGroups: [],
        workExperiences: [],
        projectExperiences: [],
        educationExperiences: ['只写明确学校/学历/专业/证书，不确定则为空数组'],
        keywords: ['ATS 关键词，最多 12 个']
      },
      null,
      2
    )
  ].join('\n');
}

function normalizeResumeDraftPayload(payload: unknown, bucket: ResumeBucket, budget: ResumeTemplateContentBudget): Omit<
  ResumeDraft,
  'id' | 'profileId' | 'bucketId' | 'generatedAt' | 'provider' | 'model' | 'promptVersion'
> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI JSON payload is not a valid resume draft object.');
  }

  const source = payload as Record<string, unknown>;
  const keywords = normalizeStringList(source.keywords).slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.keywordsMax, budget.tagsMax));
  const sections = normalizeSectionList(source.sections, budget);

  return {
    title: normalizeOptionalText(source.title) ?? '',
    sections,
    summary: clipText(normalizeOptionalText(source.summary) ?? '', Math.min(RESUME_ONE_PAGE_LIMITS.summaryMaxChars, budget.paragraphMaxChars)),
    skillGroups: normalizeSkillGroups(source.skillGroups),
    workExperiences: normalizeExperienceList(source.workExperiences),
    projectExperiences: normalizeExperienceList(source.projectExperiences),
    educationExperiences: normalizeEducationList(source.educationExperiences),
    targetJobs: [],
    keywords
  };
}

function assertResumeDraftReady(draft: ResumeDraft, bucketId: string): void {
  if (isResumeDraftReady(draft, bucketId)) {
    return;
  }

  throw new Error('AI 简历草稿不完整：缺少可渲染的模板栏目内容。请补充个人画像后重新生成。');
}

function normalizeSectionList(value: unknown, budget: ResumeTemplateContentBudget = createTemplateBudgetFallback()): ResumeDraftSection[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item): ResumeDraftSection | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return null;
      }

      const source = item as Record<string, unknown>;
      const title = normalizeOptionalText(source.title);
      const kind = normalizeSectionKind(source.kind);

      if (!title || !kind) {
        return null;
      }

      const section: ResumeDraftSection = {
        title: clipText(title, Math.min(16, budget.sectionTitleMaxChars)),
        kind
      };

      if (kind === 'paragraph') {
        const content = normalizeOptionalText(source.content ?? source.text ?? source.summary);

        if (!content) {
          return null;
        }

        section.content = clipText(content, Math.min(RESUME_ONE_PAGE_LIMITS.sectionContentMaxChars, budget.paragraphMaxChars));
      }

      if (kind === 'list') {
        const bullets = normalizeStringList(source.bullets ?? source.items ?? source.points)
          .slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.sectionBulletsMax, budget.listBulletsMax))
          .map((bullet) => clipText(bullet, Math.min(RESUME_ONE_PAGE_LIMITS.bulletMaxChars, budget.bulletMaxChars)));

        if (bullets.length === 0) {
          return null;
        }

        section.bullets = bullets;
      }

      if (kind === 'tags') {
        const tags = normalizeStringList(source.tags ?? source.items ?? source.keywords)
          .slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.sectionTagsMax, budget.tagsMax))
          .map((tag) => clipText(tag, Math.min(24, budget.tagMaxChars)));

        if (tags.length === 0) {
          return null;
        }

        section.tags = tags;
      }

      if (kind === 'experience') {
        const items = normalizeSectionItems(source.items ?? source.experiences ?? source.projects, budget);

        if (items.length === 0) {
          return null;
        }

        section.items = items;
      }

      return section;
    })
    .filter((item): item is ResumeDraftSection => Boolean(item))
    .filter(sectionHasContent)
    .slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.sectionsMax, budget.sectionsMax));
}

function normalizeSectionKind(value: unknown): ResumeDraftSectionKind | null {
  if (value === 'paragraph' || value === 'list' || value === 'experience' || value === 'tags') {
    return value;
  }

  return null;
}

function normalizeSectionItems(
  value: unknown,
  budget: ResumeTemplateContentBudget = createTemplateBudgetFallback()
): ResumeDraftSectionItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item): ResumeDraftSectionItem | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return null;
      }

      const source = item as Record<string, unknown>;
      const title = normalizeOptionalText(source.title ?? source.name ?? source.company ?? source.projectName);
      const subtitle = normalizeOptionalText(source.subtitle);
      const text = normalizeOptionalText(source.text ?? source.content ?? source.summary);
      const bullets = normalizeStringList(source.bullets ?? source.points)
        .slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.bulletsPerExperienceMax, budget.bulletsPerItemMax))
        .map((bullet) => clipText(bullet, Math.min(RESUME_ONE_PAGE_LIMITS.bulletMaxChars, budget.bulletMaxChars)));
      const tags = normalizeStringList(source.tags ?? source.keywords)
        .slice(0, Math.min(8, budget.tagsMax))
        .map((tag) => clipText(tag, Math.min(24, budget.tagMaxChars)));

      if (!title && !text && bullets.length === 0 && tags.length === 0) {
        return null;
      }

      return {
        ...(title ? { title: clipText(title, 32) } : {}),
        ...(subtitle ? { subtitle: clipText(subtitle, 36) } : {}),
        ...(text ? { text: clipText(text, Math.min(RESUME_ONE_PAGE_LIMITS.sectionContentMaxChars, budget.paragraphMaxChars)) } : {}),
        ...(bullets.length ? { bullets } : {}),
        ...(tags.length ? { tags } : {})
      };
    })
    .filter((item): item is ResumeDraftSectionItem => Boolean(item))
    .slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.sectionItemsMax, budget.experienceItemsMax));
}

function sectionHasContent(section: ResumeDraftSection): boolean {
  if (section.kind === 'paragraph') {
    return Boolean(section.content?.trim());
  }

  if (section.kind === 'list') {
    return Boolean(section.bullets?.length);
  }

  if (section.kind === 'tags') {
    return Boolean(section.tags?.length);
  }

  return Boolean(section.items?.length);
}

function normalizeSkillGroups(value: unknown): ResumeDraftSkillGroup[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return null;
      }

      const source = item as Record<string, unknown>;
      const items = normalizeStringList(source.items)
        .slice(0, RESUME_ONE_PAGE_LIMITS.skillsPerGroupMax)
        .map((skill) => clipText(skill, 24));

      if (items.length === 0) {
        return null;
      }

      const category = normalizeOptionalText(source.category);

      if (!category) {
        return null;
      }

      return {
        category,
        items
      } satisfies ResumeDraftSkillGroup;
    })
    .filter((item): item is ResumeDraftSkillGroup => Boolean(item))
    .slice(0, RESUME_ONE_PAGE_LIMITS.skillGroupsMax);
}

function normalizeExperienceList(value: unknown): ResumeDraftExperience[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item): ResumeDraftExperience | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return null;
      }

      const source = item as Record<string, unknown>;
      const title = normalizeOptionalText(source.title ?? source.name ?? source.company ?? source.projectName);
      const bullets = normalizeStringList(
        source.bullets ?? source.bullet ?? source.points ?? source.items ?? source.content ?? source.description
      )
        .slice(0, RESUME_ONE_PAGE_LIMITS.bulletsPerExperienceMax)
        .map((bullet) => clipText(bullet, RESUME_ONE_PAGE_LIMITS.bulletMaxChars));
      const subtitle = normalizeOptionalText(source.subtitle);

      if (!title || bullets.length === 0) {
        return null;
      }

      const experience: ResumeDraftExperience = {
        title,
        bullets
      };

      if (subtitle) {
        experience.subtitle = subtitle;
      }

      return experience;
    })
    .filter((item): item is ResumeDraftExperience => Boolean(item))
    .slice(0, RESUME_ONE_PAGE_LIMITS.workExperienceMax);
}

export function createResumeViewModel(
  bucket: ResumeBucket,
  _jobs: Job[],
  profile: CandidateProfile,
  draft?: ResumeDraft,
  options: ResumeRenderOptions = {}
): ResumeViewModel {
  const templateId = options.templateId ?? getDefaultResumeTemplateId();
  const templateBudget = getResumeTemplateContentBudget(templateId);

  return {
    candidateName: profile.name || '候选人',
    candidatePhotoDataUrl: profile.profilePhotoDataUrl,
    title: normalizeResumeTitle(draft?.title || ''),
    personalInfo: createResumePersonalInfo(profile),
    sections: draft ? createResumeSections(draft, templateBudget) : [],
    summary: clipText(draft?.summary || '', Math.min(RESUME_ONE_PAGE_LIMITS.summaryMaxChars, templateBudget.paragraphMaxChars)),
    skillGroups: draft?.skillGroups.length
      ? draft.skillGroups.slice(0, RESUME_ONE_PAGE_LIMITS.skillGroupsMax).map((group) => ({
          category: group.category,
          items: group.items.slice(0, RESUME_ONE_PAGE_LIMITS.skillsPerGroupMax).map((item) => clipText(item, 24))
        }))
      : [],
    workExperiences: draft?.workExperiences.length
      ? limitExperienceList(draft.workExperiences, RESUME_ONE_PAGE_LIMITS.workExperienceMax)
      : [],
    projectExperiences: draft?.projectExperiences.length
      ? limitExperienceList(draft.projectExperiences, RESUME_ONE_PAGE_LIMITS.projectExperienceMax)
      : [],
    educationExperiences: draft?.educationExperiences.length
      ? normalizeEducationList(draft.educationExperiences)
      : normalizeEducationList(profile.educationExperiences),
    keywords: draft?.keywords.length
      ? draft.keywords.slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.keywordsMax, templateBudget.tagsMax))
      : []
  };
}

function createResumeSections(draft: ResumeDraft, budget: ResumeTemplateContentBudget): ResumeDraftSection[] {
  const sections = normalizeSectionList(draft.sections, budget);

  if (sections.length > 0) {
    return sections;
  }

  return createLegacySections(draft, budget);
}

function createLegacySections(draft: ResumeDraft, budget: ResumeTemplateContentBudget): ResumeDraftSection[] {
  const sections: ResumeDraftSection[] = [];
  const summary = clipText(draft.summary || '', Math.min(RESUME_ONE_PAGE_LIMITS.summaryMaxChars, budget.paragraphMaxChars));
  const workItems = limitExperienceList(draft.workExperiences, RESUME_ONE_PAGE_LIMITS.workExperienceMax);
  const projectItems = limitExperienceList(draft.projectExperiences, RESUME_ONE_PAGE_LIMITS.projectExperienceMax);
  const tags = [...draft.keywords, ...draft.skillGroups.flatMap((group) => group.items)]
    .slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.sectionTagsMax, budget.tagsMax))
    .map((tag) => clipText(tag, Math.min(24, budget.tagMaxChars)));
  const education = normalizeEducationList(draft.educationExperiences);

  if (summary) {
    sections.push({
      title: '职业定位',
      kind: 'paragraph',
      content: summary
    });
  }

  if (workItems.length > 0) {
    sections.push({
      title: '核心经历',
      kind: 'experience',
      items: workItems
    });
  }

  if (projectItems.length > 0) {
    sections.push({
      title: '代表成果',
      kind: 'experience',
      items: projectItems
    });
  }

  if (tags.length > 0) {
    sections.push({
      title: '能力标签',
      kind: 'tags',
      tags
    });
  }

  if (education.length > 0) {
    sections.push({
      title: '教育 / 证书',
      kind: 'list',
      bullets: education
    });
  }

  return sections.slice(0, Math.min(RESUME_ONE_PAGE_LIMITS.sectionsMax, budget.sectionsMax));
}

function createResumePersonalInfo(profile: CandidateProfile): string[] {
  const city = profile.currentCity || profile.targetCities[0] || '';
  const entries = [
    profile.age ? `年龄：${clipText(profile.age, 12)}` : '',
    profile.phone ? `电话：${clipText(profile.phone, 24)}` : '',
    profile.email ? `邮箱：${clipText(profile.email, 40)}` : '',
    city ? `城市：${clipText(city, 16)}` : ''
  ];

  return entries.filter(Boolean);
}

function createTemplateBudgetFallback(): ResumeTemplateContentBudget {
  return {
    sectionsMax: RESUME_ONE_PAGE_LIMITS.sectionsMax,
    sectionTitleMaxChars: 16,
    paragraphMaxChars: RESUME_ONE_PAGE_LIMITS.sectionContentMaxChars,
    listBulletsMax: RESUME_ONE_PAGE_LIMITS.sectionBulletsMax,
    experienceItemsMax: RESUME_ONE_PAGE_LIMITS.sectionItemsMax,
    bulletsPerItemMax: RESUME_ONE_PAGE_LIMITS.bulletsPerExperienceMax,
    bulletMaxChars: RESUME_ONE_PAGE_LIMITS.bulletMaxChars,
    tagsMax: RESUME_ONE_PAGE_LIMITS.sectionTagsMax,
    tagMaxChars: 24
  };
}

function normalizeResumeTitle(value: string): string {
  const cleaned = value
    .replace(/定制简历|简历|版/g, '')
    .replace(/[·|｜].*$/g, '')
    .trim();

  return cleaned;
}

function createBucketFromDraft(draft: BucketDraft, now: string): ResumeBucket {
  const sharedKeywords = [...draft.keywords.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 8)
    .map(([keyword]) => keyword);
  const confidence = roundScore(
    draft.analyses.reduce((sum, analysis) => sum + confidenceToScore(analysis.confidence), 0) /
      Math.max(draft.analyses.length, 1)
  );

  return {
    id: draft.id,
    name: `${draft.roleFamily}版`,
    functionArea: inferFunctionArea(draft.roleFamily, sharedKeywords),
    roleFamily: draft.roleFamily,
    specialization: sharedKeywords.slice(0, 3).join(' / ') || undefined,
    jobIds: draft.jobs.map((job) => job.id),
    sharedKeywords,
    resumeAngle: buildResumeAngle(draft.roleFamily, sharedKeywords),
    evidenceSummary: `该桶包含 ${draft.jobs.length} 条职位，主要围绕 ${sharedKeywords.slice(0, 4).join('、') || draft.roleFamily} 展开。`,
    confidence,
    createdAt: now,
    updatedAt: now
  };
}

function createStrategy(
  job: Job,
  analysis: JobAnalysis,
  profile: CandidateProfile,
  bucket?: ResumeBucket
): ResumeStrategy {
  const matchScore = analysis.scoreOverall / 5;
  const opportunityValue = calculateOpportunityValue(analysis);
  const customizationLift = calculateCustomizationLift(analysis, bucket);
  const riskPenalty = calculateRiskPenalty(analysis);
  const customizationCost = calculateCustomizationCost(job, analysis, profile);
  const customPriority = roundScore(
    matchScore * 0.35 +
      opportunityValue * 0.25 +
      customizationLift * 0.25 -
      riskPenalty * 0.1 -
      customizationCost * 0.05
  );
  const bucketConfidence = bucket ? calculateBucketConfidence(job, analysis, bucket) : 0;
  const strategy =
    analysis.recommendation === 'skip' || riskPenalty >= 0.55
      ? 'skip'
      : customPriority >= 0.75 && matchScore >= 0.65 && riskPenalty < 0.35
        ? 'custom'
        : 'batch';

  return {
    jobId: job.id,
    bucketId: bucket?.id,
    strategy,
    bucketConfidence,
    customPriority,
    customizationLift,
    customizationCost,
    riskPenalty,
    reason: buildStrategyReason(strategy, job, analysis, bucket),
    suggestedResumeAngle: bucket?.resumeAngle ?? analysis.nextAction
  };
}

function normalizeRoleFamily(value: string): string {
  return (
    value
      .replace(/[（(].*?[)）]/g, '')
      .replace(/高级|资深|初级|中级|实习|专家|主管|经理/g, '')
      .replace(/\s+/g, '')
      .trim() || '通用岗位'
  );
}

function createBucketId(roleFamily: string): string {
  return `bucket-${roleFamily.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')}`;
}

function extractKeywords(job: Job, analysis: JobAnalysis, profile: CandidateProfile): string[] {
  return pickUnique([
    ...job.skills,
    ...analysis.matchedSkills,
    ...analysis.strengths,
    ...profile.skills.filter((skill) => job.description.includes(skill) || job.skills.includes(skill))
  ]).slice(0, 12);
}

function calculateOpportunityValue(analysis: JobAnalysis): number {
  const recommendationBoost = analysis.recommendation === 'apply' ? 0.15 : analysis.recommendation === 'consider' ? 0.05 : 0;
  const salaryScore = analysis.salaryFit === 'good' ? 0.85 : analysis.salaryFit === 'ok' ? 0.65 : analysis.salaryFit === 'low' ? 0.3 : 0.45;
  const locationScore = analysis.locationFit === 'match' ? 0.1 : analysis.locationFit === 'acceptable' ? 0.05 : 0;
  return clampScore(salaryScore + recommendationBoost + locationScore);
}

function calculateCustomizationLift(analysis: JobAnalysis, bucket?: ResumeBucket): number {
  const hasUsefulGaps = analysis.softGaps.length > 0 || analysis.missingSkills.length > 0;
  const hasEvidence = analysis.matchedSkills.length > 0 || analysis.strengths.length > 0;
  const bucketLift = bucket && bucket.confidence < 0.72 ? 0.12 : 0;
  return clampScore((hasUsefulGaps && hasEvidence ? 0.72 : 0.48) + bucketLift);
}

function calculateRiskPenalty(analysis: JobAnalysis): number {
  const hardStopPenalty = Math.min(0.55, analysis.hardStops.length * 0.25);
  const riskPenalty = Math.min(0.25, analysis.risks.length * 0.06);
  const salaryPenalty = analysis.salaryFit === 'low' ? 0.16 : 0;
  const locationPenalty = analysis.locationFit === 'mismatch' ? 0.18 : 0;
  return clampScore(hardStopPenalty + riskPenalty + salaryPenalty + locationPenalty);
}

function calculateCustomizationCost(job: Job, analysis: JobAnalysis, profile: CandidateProfile): number {
  const missingPenalty = Math.min(0.45, analysis.missingSkills.length * 0.06);
  const detailPenalty = job.detailCaptured ? 0 : 0.15;
  const profilePenalty = profile.resumeSummary.trim() ? 0 : 0.2;
  return clampScore(missingPenalty + detailPenalty + profilePenalty);
}

function calculateBucketConfidence(job: Job, analysis: JobAnalysis, bucket: ResumeBucket): number {
  const keywordHits = bucket.sharedKeywords.filter((keyword) => {
    const source = `${job.title} ${job.description} ${job.skills.join(' ')} ${analysis.matchedSkills.join(' ')}`;
    return source.toLowerCase().includes(keyword.toLowerCase());
  }).length;
  const keywordScore = bucket.sharedKeywords.length > 0 ? keywordHits / bucket.sharedKeywords.length : 0.4;
  const confidenceScore = confidenceToScore(analysis.confidence);
  return roundScore(keywordScore * 0.55 + confidenceScore * 0.35 + Math.min(bucket.jobIds.length, 5) * 0.02);
}

function buildStrategyReason(
  strategy: ResumeStrategyKind,
  job: Job,
  analysis: JobAnalysis,
  bucket?: ResumeBucket
): string {
  if (strategy === 'skip') {
    return analysis.hardStops[0] || analysis.risks[0] || '该职位当前风险较高，暂不建议投入简历定制成本。';
  }

  if (strategy === 'custom') {
    return `“${job.title}”匹配度较高，且可通过突出 ${analysis.matchedSkills.slice(0, 3).join('、') || bucket?.roleFamily || '相关经历'} 提升命中率。`;
  }

  return `可使用“${bucket?.name ?? '通用'}”批量投递，核心卖点与该职位需求基本一致。`;
}

function buildResumeAngle(roleFamily: string, keywords: string[]): string {
  const keywordText = keywords.slice(0, 4).join('、');
  return keywordText ? `主打 ${roleFamily} 能力，突出 ${keywordText} 等关键词。` : `主打 ${roleFamily} 相关经验和稳定交付能力。`;
}

function inferFunctionArea(roleFamily: string, keywords: string[]): string {
  const source = `${roleFamily} ${keywords.join(' ')}`.toLowerCase();

  if (/react|前端|后端|java|python|开发|工程师|算法|数据/.test(source)) {
    return '技术研发';
  }

  if (/运营|内容|增长|电商|社媒|市场/.test(source)) {
    return '市场/运营';
  }

  if (/销售|商务|客户|bd/.test(source)) {
    return '销售/商务';
  }

  if (/质量|制程|供应链|生产|采购|检验/.test(source)) {
    return '制造/供应链';
  }

  return '通用职能';
}

function pickUnique(values: string[]): string[] {
  const seen = new Set<string>();

  return values
    .map((value) => value.trim())
    .filter((value) => {
      if (!value) {
        return false;
      }

      const key = value.toLowerCase();
      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
}

function limitExperienceList(items: ResumeDraftExperience[], maxItems: number): ResumeDraftExperience[] {
  return items.slice(0, maxItems).map((item) => ({
    title: clipText(item.title, 32),
    ...(item.subtitle ? { subtitle: clipText(item.subtitle, 36) } : {}),
    bullets: item.bullets
      .slice(0, RESUME_ONE_PAGE_LIMITS.bulletsPerExperienceMax)
      .map((bullet) => clipText(bullet, RESUME_ONE_PAGE_LIMITS.bulletMaxChars))
  }));
}

function clipText(value: string, maxChars: number): string {
  const trimmed = value.trim();

  if (trimmed.length <= maxChars) {
    return trimmed;
  }

  return `${trimmed.slice(0, Math.max(0, maxChars - 1)).trim()}…`;
}

function normalizeStringList(value: unknown): string[] {
  if (typeof value === 'string') {
    return pickUnique(
      value
        .split(/\n|；|;|。/)
        .map((item) => item.trim())
        .filter(Boolean)
    );
  }

  if (!Array.isArray(value)) {
    return [];
  }

  return pickUnique(value.map((item) => (typeof item === 'string' ? item : '')));
}

function normalizeEducationList(value: unknown): string[] {
  return normalizeStringList(value)
    .filter(isMeaningfulEducation)
    .slice(0, RESUME_ONE_PAGE_LIMITS.educationMax)
    .map((item) => clipText(item, 48));
}

function isMeaningfulEducation(value: string): boolean {
  const compact = value.replace(/\s+/g, '').toLowerCase();

  if (!compact) {
    return false;
  }

  if (/(相关专业|某某|待补充|未填写|不详|未知|暂无|n\/a|xx|xxx)/i.test(compact)) {
    return false;
  }

  if (/^(本科|硕士|博士|大专|专科|学历|学位|证书|相关证书)$/.test(compact)) {
    return false;
  }

  return /(大学|学院|学校|university|college|认证|证书|资格证|职称|cet-|雅思|托福|pmp|软考)/i.test(compact);
}

function normalizeOptionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function confidenceToScore(confidence: JobAnalysis['confidence']): number {
  if (confidence === 'high') {
    return 0.9;
  }

  if (confidence === 'low') {
    return 0.45;
  }

  return 0.68;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function roundScore(value: number): number {
  return Math.round(clampScore(value) * 100) / 100;
}

function sanitizeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-');
}
