export const JOB_ASSISTANT_PROMPT_CONTRACT_VERSION = '2026.07.30.2';

export type JobAssistantProfileModuleId =
  | 'personal'
  | 'work'
  | 'projects'
  | 'education'
  | 'skills'
  | 'summary';

export interface JobAssistantPrompt {
  system: string;
  user: string;
  temperature: number;
  enableThinking: boolean;
  thinkingBudget?: number;
}

type JsonObject = Record<string, unknown>;

const RESUME_THINKING_BUDGET = 8_192;

const PROFILE_MODULE_SCHEMAS: Record<JobAssistantProfileModuleId, string> = {
  personal: '{"name":"","profilePhotoDataUrl":"","age":"","phone":"","email":"","currentCity":"","targetRoles":[],"targetCities":[],"remotePreference":"any","salaryExpectation":""}',
  work: '{"workExperiences":["完整工作经历文本"]}',
  projects: '{"projectExperiences":["完整项目经历文本"]}',
  education: '{"educationExperiences":["学校｜专业｜时间\\n学历及其他事实"]}',
  skills: '{"skills":[],"strengths":[],"avoidKeywords":[]}',
  summary: '{"resumeSummary":""}'
};

const PROFILE_MODULE_GUIDANCE: Record<JobAssistantProfileModuleId, string> = {
  personal: '只提取明确出现的个人信息和求职偏好，不猜测缺失内容。',
  work: [
    '不要判断或拆分公司数量、任职阶段，也不要强制补齐公司、职位或时间字段。',
    '所有工作经历内容合并为 workExperiences 中唯一的一个字符串；数组长度必须为 1，禁止返回对象或 content 等嵌套字段。',
    '在这个完整字符串内整理段落和换行，使职责、关键行动和成果清晰可读。',
    '必须在不增加事实的前提下进行可感知改写：删除口语和重复表达，使用准确动词，突出职责范围、协作对象、交付物和已有数字。',
    '原文没有明确写出的“上线、成功、提升效率、主导、全权负责”等结果或责任程度一律不得补充。'
  ].join('\n'),
  projects: [
    '不要判断或拆分项目数量，也不要强制补齐项目名称、时间或担任角色。',
    '所有项目内容合并为 projectExperiences 中唯一的一个字符串；数组长度必须为 1，禁止返回对象或 content 等嵌套字段。',
    '在这个完整字符串内整理段落和换行，使背景、职责、关键行动和成果清晰可读。',
    '“能力关键词”“技术方法”“技术栈”“作品集地址”等信息按原文语义保留，不要猜测它属于哪个项目。',
    '必须在不增加事实的前提下进行可感知改写：删除口语和重复表达，使用准确动词，突出本人贡献、交付物和已有数字。',
    '原文没有明确写出的“上线、成功、提升效率、主导、全权负责”等结果或责任程度一律不得补充。'
  ].join('\n'),
  education: '识别所有学校或教育阶段，每段教育经历必须成为 educationExperiences 的一个独立数组元素，不得合并。',
  skills: '技能、优势和避雷关键词分别归入对应数组；去重并统一名称，不得新增用户未提供的能力。',
  summary: '重写为 3—5 句可直接放入简历的职业摘要，突出定位、核心能力和真实成果，不得照抄原文。'
};

export function buildJobAnalysisContractPrompt(body: unknown): JobAssistantPrompt {
  const request = requireObject(body, 'request');
  const job = requireObject(request.job, 'job');
  const profile = withoutProfileBinaryData(requireObject(request.profile, 'profile'));
  requireText(job.id, 'job_id');

  return {
    temperature: 0.2,
    enableThinking: false,
    system: [
      '你是一个职位分析助手。',
      '根据用户画像和一个职位，输出严格可解析的 JSON 对象。',
      '不得编造用户经历；信息不足时降低 confidence 并说明风险。',
      'scoreOverall 为 0 到 5；recommendation 只能是 apply、consider、skip。',
      'salaryFit 只能是 low、ok、good、unknown。',
      'locationFit 只能是 match、acceptable、mismatch、unknown。',
      'confidence 只能是 low、medium、high。',
      '数组字段必须是字符串数组，只返回 JSON，不要 Markdown 或解释。'
    ].join('\n'),
    user: [
      '分析这个职位是否值得用户投递，并给出差距和下一步行动。',
      `用户画像: ${JSON.stringify(profile)}`,
      `职位数据: ${JSON.stringify(job)}`,
      '必须返回：{"scoreOverall":4.2,"recommendation":"apply","roleType":"","matchedSkills":[],"missingSkills":[],"hardStops":[],"softGaps":[],"strengths":[],"risks":[],"salaryFit":"unknown","locationFit":"unknown","summary":"","nextAction":"","confidence":"medium"}'
    ].join('\n\n')
  };
}

export function buildResumeGenerationContractPrompt(body: unknown): JobAssistantPrompt {
  const request = requireObject(body, 'request');
  const bucket = requireObject(request.bucket, 'bucket');
  const profile = withoutProfileBinaryData(requireObject(request.profile, 'profile'));
  const template = requireObject(request.template, 'template');
  if (!Array.isArray(request.jobs) || request.jobs.length === 0) throw new Error('JOBS_REQUIRED');
  requireText(bucket.id, 'bucket_id');

  return {
    temperature: 0.45,
    enableThinking: true,
    thinkingBudget: RESUME_THINKING_BUDGET,
    system: [
      '你是资深中文简历策略顾问和写作者。',
      '根据用户真实画像、目标职位簇和模板规划，生成一份中文一页简历草稿。',
      '以目标岗位语言重排真实经历，允许职能转译，但禁止编造公司、学校、时间、业绩、职责或证书。',
      '每条经历使用动作、场景、方法和结果组织；没有数字时不得捏造数字。',
      '只返回 JSON，不要 Markdown 或解释。',
      '优先返回 sections；sections[].kind 只能是 paragraph、list、experience、tags。',
      'paragraph 使用 content；list 使用 bullets；experience 使用 items；tags 使用 tags。',
      '栏目、顺序和篇幅必须遵守传入的模板规划。'
    ].join('\n'),
    user: [
      '生成一份包装到位但事实诚实的简历草稿。',
      `用户画像: ${JSON.stringify(profile)}`,
      `简历策略: ${JSON.stringify(bucket)}`,
      `目标职位: ${JSON.stringify(request.jobs)}`,
      `模板规划: ${JSON.stringify(template)}`,
      '返回对象至少包含 title、sections、summary、skillGroups、workExperiences、projectExperiences、educationExperiences、keywords。'
    ].join('\n\n')
  };
}

export function buildProfileEnhancementContractPrompt(body: unknown): JobAssistantPrompt {
  const request = requireObject(body, 'request');
  const text = requireText(request.text, 'text');
  const moduleId = normalizeProfileModuleId(request.moduleId);
  const moduleSchema = moduleId ? PROFILE_MODULE_SCHEMAS[moduleId] : undefined;

  return {
    temperature: 0.2,
    enableThinking: false,
    system: [
      '你是求职画像结构化与简历润色助手。',
      '把用户提供的事实整理为严格 JSON，禁止编造经历。',
      '不确定的信息使用空字符串或空数组。',
      'remotePreference 只能是 remote、hybrid、onsite、any。',
      moduleId
        ? `本次只处理 ${moduleId} 模块，只能返回指定字段，不得把内容放进其他画像字段。`
        : '本次处理完整画像。',
      moduleId ? PROFILE_MODULE_GUIDANCE[moduleId] : '',
      moduleId
        ? '只要用户输入非空，指定模块的结果也必须非空；无法进一步润色时原样保留事实，不得返回空数组或空字符串。'
        : '无法确认的信息可以留空，但不得丢弃用户明确提供的事实。',
      '只返回 JSON，不要 Markdown 或解释。'
    ].join('\n'),
    user: [
      moduleId ? `润色并结构化画像模块 ${moduleId}。` : '整理下面的用户描述。',
      text,
      moduleSchema
        ? `严格按这个 JSON 结构返回：${moduleSchema}`
        : '返回字段：name,profilePhotoDataUrl,age,phone,email,currentCity,targetRoles,targetCities,remotePreference,salaryExpectation,skills,strengths,workExperiences,projectExperiences,educationExperiences,avoidKeywords,resumeSummary。'
    ].join('\n\n')
  };
}

export function buildProfileEnhancementRepairContractPrompt(
  prompt: JobAssistantPrompt
): JobAssistantPrompt {
  return {
    ...prompt,
    temperature: 0.35,
    system: [
      prompt.system,
      '上一轮没有生成可用改写。本轮必须重新理解输入，并返回非空且经过实质改写的目标模块。'
    ].join('\n'),
    user: [
      prompt.user,
      '重新输出。禁止返回空数组；禁止原样复制整段输入。工作或项目模块必须把全部内容放在数组中唯一的一个字符串内；教育模块仍可按学校或阶段拆分。'
    ].join('\n\n')
  };
}

export function normalizeProfileModuleId(value: unknown): JobAssistantProfileModuleId | undefined {
  if (value === undefined || value === '') return undefined;
  if (
    value === 'personal'
    || value === 'work'
    || value === 'projects'
    || value === 'education'
    || value === 'skills'
    || value === 'summary'
  ) {
    return value;
  }
  throw new Error('MODULE_ID_INVALID');
}

function requireObject(value: unknown, field: string): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field.toUpperCase()}_REQUIRED`);
  }
  return value as JsonObject;
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${field.toUpperCase()}_REQUIRED`);
  return value.trim();
}

function withoutProfileBinaryData(profile: JsonObject): JsonObject {
  const { profilePhotoDataUrl: _profilePhotoDataUrl, ...textProfile } = profile;
  return textProfile;
}
