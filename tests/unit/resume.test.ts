import { describe, expect, it } from 'vitest';
import {
  buildResumeHtml,
  buildResumeHtmlDocument,
  buildResumePlan,
  createResumeViewModel,
  createResumeHtmlFilename,
  createResumeFilename,
  isResumeDraftReady,
  listResumeTemplates,
  RESUME_ONE_PAGE_LIMITS,
  type ResumeBucket
} from '../../src/resume';
import type { CandidateProfile, Job, JobAnalysis, ResumeDraft } from '../../src/shared/models/job';
import { getResumeSelectionState } from '../../src/workbench/pages/ResumePage';

describe('resume global selection state', () => {
  it('reports none, partial, and all states', () => {
    expect(getResumeSelectionState(0, 10)).toBe('none');
    expect(getResumeSelectionState(4, 10)).toBe('partial');
    expect(getResumeSelectionState(10, 10)).toBe('all');
  });

  it('does not report all when the resume list is empty', () => {
    expect(getResumeSelectionState(0, 0)).toBe('none');
  });
});

describe('buildResumePlan', () => {
  it('groups analyzed jobs into resume buckets and marks custom priorities', () => {
    const profile = createProfile();
    const jobs = [
      createJob('job-1', 'React 前端工程师', ['React', 'TypeScript']),
      createJob('job-2', 'Web 前端开发', ['React', '性能优化']),
      createJob('job-3', '销售顾问', ['客户开发'])
    ];
    const analyses = {
      'job-1': createAnalysis('job-1', {
        roleType: '前端开发',
        scoreOverall: 4.8,
        confidence: 'high',
        salaryFit: 'good',
        softGaps: ['需要突出复杂表单经验'],
        missingSkills: ['性能优化']
      }),
      'job-2': createAnalysis('job-2', {
        roleType: '前端开发',
        scoreOverall: 4.1,
        confidence: 'medium',
        salaryFit: 'ok'
      }),
      'job-3': createAnalysis('job-3', {
        roleType: '销售顾问',
        recommendation: 'skip',
        scoreOverall: 2.1,
        hardStops: ['岗位方向不匹配']
      })
    } satisfies Record<string, JobAnalysis>;

    const plan = buildResumePlan(jobs, analyses, profile);

    expect(plan.buckets).toHaveLength(1);
    expect(plan.buckets[0]).toMatchObject({
      name: '前端开发版',
      functionArea: '技术研发',
      jobIds: ['job-1', 'job-2']
    });
    expect(plan.batchJobCount).toBe(1);
    expect(plan.customStrategies).toHaveLength(1);
    expect(plan.customStrategies[0]?.jobId).toBe('job-1');
    expect(plan.strategies.find((strategy) => strategy.jobId === 'job-3')?.strategy).toBe('skip');
  });

  it('keeps every apply or consider job available for resume generation', () => {
    const profile = createProfile();
    const jobs = [
      createJob('job-1', '化工实验仪器技术工程师', ['仪器']),
      createJob('job-2', 'CMA技术负责人', ['CMA']),
      createJob('job-3', '实验室技术负责人', ['实验室']),
      createJob('job-4', '实验室认证销售工程师', ['认证'])
    ];
    const analyses = Object.fromEntries(jobs.map((job, index) => [
      job.id,
      createAnalysis(job.id, {
        roleType: job.title,
        recommendation: 'consider',
        scoreOverall: 3.5,
        hardStops: index < 2 ? ['存在需要人工确认的门槛', '另一项风险'] : [],
        risks: index < 2 ? ['风险一', '风险二'] : []
      })
    ]));

    const plan = buildResumePlan(jobs, analyses, profile);

    expect(plan.strategies).toHaveLength(4);
    expect(plan.strategies.every((strategy) => strategy.strategy !== 'skip')).toBe(true);
    expect(plan.buckets.flatMap((bucket) => bucket.jobIds)).toHaveLength(4);
  });
});

describe('buildResumeHtml', () => {
  it('creates a serializable XHTML resume sheet for image export', () => {
    const profile = createProfile();
    const bucket: ResumeBucket = {
      id: 'bucket-frontend',
      name: '前端开发版',
      functionArea: '技术研发',
      roleFamily: '前端开发',
      specialization: 'React / TypeScript',
      jobIds: ['job-1'],
      sharedKeywords: ['React', 'TypeScript', '<script>'],
      resumeAngle: '主打前端开发能力。',
      evidenceSummary: '该桶包含 1 条职位。',
      confidence: 0.86,
      createdAt: '2026-07-04T00:00:00.000Z',
      updatedAt: '2026-07-04T00:00:00.000Z'
    };

    const draft = createDraft(profile.id, bucket.id, {
      title: '前端工程师',
      skillGroups: [{ category: '前端能力', items: ['React', '<script>'] }],
      keywords: ['React', '<script>']
    });
    const html = buildResumeHtml(bucket, [createJob('job-1', 'React 前端工程师', ['React'])], profile, draft, {
      templateId: 'orbit-color-4'
    });

    expect(html).toContain('xmlns="http://www.w3.org/1999/xhtml"');
    expect(html).toContain('class="resume-template resume-template-orbit orbit-color-4"');
    expect(html).toContain('class="orbit-profile"');
    expect(html).toContain('前端工程师');
    expect(html).toContain('基本信息');
    expect(html).toContain('电话：13800138000');
    expect(html).toContain('邮箱：zhangsan@example.com');
    expect(html).toContain('城市：上海');
    expect(html).toContain('浙江科技学院 · 信息与计算科学 · 本科');
    // 技能/教育在侧栏，主栏经历在后：侧栏 DOM 先于主栏
    expect(html).toContain('class="orbit-sidebar"');
    expect(html).toContain('class="orbit-main"');
    expect(html.indexOf('能力标签')).toBeLessThan(html.indexOf('核心经历'));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('目标职位');
  });

  it('uses AI resume draft content when provided', () => {
    const profile = createProfile();
    const bucket: ResumeBucket = {
      id: 'bucket-frontend',
      name: '前端开发版',
      functionArea: '技术研发',
      roleFamily: '前端开发',
      jobIds: ['job-1'],
      sharedKeywords: ['React'],
      resumeAngle: '主打前端开发能力。',
      evidenceSummary: '该桶包含 1 条职位。',
      confidence: 0.86,
      createdAt: '2026-07-04T00:00:00.000Z',
      updatedAt: '2026-07-04T00:00:00.000Z'
    };
    const draft = createDraft(profile.id, bucket.id, {
      title: '前端工程师定制简历',
      summary: 'AI 改写后的职业摘要。',
      skillGroups: [{ category: '前端能力', items: ['React', 'TypeScript'] }],
      workExperiences: [{ title: '企业级前端开发经历', bullets: ['负责复杂表单和权限模块交付。'] }],
      projectExperiences: [{ title: '候选人管理系统', bullets: ['完成组件抽象和性能优化。'] }],
      educationExperiences: ['浙江科技学院 · 信息与计算科学 · 本科'],
      keywords: ['React']
    });

    const html = buildResumeHtml(bucket, [createJob('job-1', 'React 前端工程师', ['React'])], profile, draft);

    expect(html).toContain('AI 改写后的职业摘要。');
    expect(html).toContain('企业级前端开发经历');
    expect(html).toContain('候选人管理系统');
    const documentHtml = buildResumeHtmlDocument(
      bucket,
      [createJob('job-1', 'React 前端工程师', ['React'])],
      profile,
      draft
    );
    expect(documentHtml).toContain('#D24726');
    expect(documentHtml).toContain('#4472C4');
    expect(documentHtml).not.toContain('#7b2cbf');
    expect(documentHtml).not.toContain('#5b21b6');
  });

  it('renders template-driven AI sections instead of fixed resume headings', () => {
    const profile = createProfile();
    const bucket = createBucket();
    const draft = createDraft(profile.id, bucket.id, {
      title: 'AI 产品经理',
      sections: [
        {
          title: '岗位匹配',
          kind: 'paragraph',
          content: '具备 AI 工具产品设计、项目协同和客户需求理解能力，适合面向业务提效的 AI 产品岗位。'
        },
        {
          title: '能力证据',
          kind: 'list',
          bullets: ['独立推进 AI 工具从需求到上线', '熟悉 RAG、Agent 和多轮对话的产品化边界', '具备客户沟通和流程管理经验']
        },
        {
          title: '经历与项目',
          kind: 'experience',
          items: [
            {
              title: 'AI 工具与检测行业协同经验',
              bullets: ['完成 macOS AI 应用的需求分析、设计、开发协调和上线', '在检测项目中负责需求沟通、流程跟进和交付协调']
            }
          ]
        },
        {
          title: '关键词',
          kind: 'tags',
          tags: ['AI 产品', '需求分析', 'RAG', 'Agent', '项目管理', '原型设计']
        }
      ]
    });

    const html = buildResumeHtml(bucket, [createJob('job-1', 'AI 产品经理', ['RAG'])], profile, draft, {
      templateId: 'orbit-color-6'
    });

    expect(isResumeDraftReady(draft, bucket.id)).toBe(true);
    expect(html).toContain('岗位匹配');
    expect(html).toContain('能力证据');
    expect(html).toContain('经历与项目');
    expect(html).not.toContain('个人摘要');
    expect(html).not.toContain('工作经历');
    expect(html).not.toContain('项目经历');
    expect(html).not.toContain('技能关键词');
  });

  it('does not mark fallback-shaped draft as ready for download', () => {
    const profile = createProfile();
    const draft: ResumeDraft = {
      id: 'draft-1',
      profileId: profile.id,
      bucketId: 'bucket-frontend',
      title: '前端工程师定制简历',
      summary: 'AI 改写后的职业摘要。',
      skillGroups: [{ category: '前端能力', items: ['React'] }],
      workExperiences: [],
      projectExperiences: [],
      educationExperiences: [],
      targetJobs: [],
      keywords: ['React'],
      generatedAt: '2026-07-05T00:00:00.000Z',
      provider: 'deepseek',
      model: 'deepseek-chat',
      promptVersion: 'test'
    };

    expect(isResumeDraftReady(draft, 'bucket-frontend')).toBe(false);
  });

  it('keeps rendered resume view within one-page content limits', () => {
    const profile = createProfile();
    const bucket = createBucket();
    const longBullet = '这是一条非常长的经历描述，用来模拟 AI 输出过长内容，需要在进入单页中文简历模板前被截断，避免打印版 PDF 排版溢出。';
    const draft = createDraft(profile.id, bucket.id, {
      title: '前端工程师定制简历',
      summary: longBullet.repeat(3),
      skillGroups: [
        { category: '前端能力', items: ['React', 'TypeScript', '性能优化', '组件抽象', '复杂表单', '权限系统', '超额关键词'] },
        { category: '工程能力', items: ['Vite', 'Vitest'] },
        { category: '业务能力', items: ['招聘业务'] },
        { category: '多余分组', items: ['不应出现'] }
      ],
      workExperiences: Array.from({ length: 4 }, (_, index) => ({
        title: `工作经历 ${index + 1}`,
        bullets: [longBullet, longBullet, longBullet, longBullet]
      })),
      projectExperiences: Array.from({ length: 4 }, (_, index) => ({
        title: `项目经历 ${index + 1}`,
        bullets: [longBullet, longBullet, longBullet, longBullet]
      })),
      educationExperiences: ['浙江科技学院 · 信息与计算科学 · 本科', 'PMP 项目管理专业人士认证', '软考中级证书', '多余证书'],
      keywords: ['React']
    });

    const view = createResumeViewModel(bucket, [createJob('job-1', 'React 前端工程师', ['React'])], profile, draft);

    expect(view.summary.length).toBeLessThanOrEqual(RESUME_ONE_PAGE_LIMITS.summaryMaxChars);
    expect(view.skillGroups).toHaveLength(RESUME_ONE_PAGE_LIMITS.skillGroupsMax);
    expect(view.skillGroups[0]?.items).toHaveLength(RESUME_ONE_PAGE_LIMITS.skillsPerGroupMax);
    expect(view.workExperiences).toHaveLength(RESUME_ONE_PAGE_LIMITS.workExperienceMax);
    expect(view.projectExperiences).toHaveLength(RESUME_ONE_PAGE_LIMITS.projectExperienceMax);
    expect(view.workExperiences[0]?.bullets).toHaveLength(RESUME_ONE_PAGE_LIMITS.bulletsPerExperienceMax);
    expect(view.workExperiences[0]?.bullets[0]?.length).toBeLessThanOrEqual(RESUME_ONE_PAGE_LIMITS.bulletMaxChars);
  });

  it('applies template-specific budget so orbit stays closer to one page', () => {
    const profile = createProfile();
    const bucket = createBucket();
    const longText = '这是一段故意写得很长的简历内容，用来验证 Orbit 模板在生成和渲染前都会按模板预算裁剪，避免一份简历轻易被撑到第二页。';
    const draft = createDraft(profile.id, bucket.id, {
      sections: [
        { title: '职业简介', kind: 'paragraph', content: longText.repeat(2) },
        {
          title: '核心经历',
          kind: 'experience',
          items: [
            { title: '经历一', subtitle: '2021-2024', bullets: [longText, longText, longText, longText] },
            { title: '经历二', subtitle: '2020-2021', bullets: [longText, longText, longText, longText] },
            { title: '经历三', subtitle: '2019-2020', bullets: [longText, longText, longText, longText] }
          ]
        },
        {
          title: '项目成果',
          kind: 'experience',
          items: [
            { title: '项目一', bullets: [longText, longText, longText, longText] },
            { title: '项目二', bullets: [longText, longText, longText, longText] },
            { title: '项目三', bullets: [longText, longText, longText, longText] }
          ]
        },
        {
          title: '技能栈',
          kind: 'tags',
          tags: ['AI产品规划', 'Prompt Engineering', 'Agent', 'RAG', 'Python', 'Node.js', 'TypeScript', 'ChatGPT', 'Claude', 'Gemini', 'SQLite', 'REST API']
        },
        { title: '教育背景', kind: 'list', bullets: [longText, longText, longText, longText] },
        { title: '额外信息', kind: 'list', bullets: [longText, longText, longText, longText] }
      ]
    });

    const view = createResumeViewModel(bucket, [createJob('job-1', 'AI 产品经理', ['Agent'])], profile, draft, {
      templateId: 'orbit-color-4'
    });

    expect(view.sections.length).toBeLessThanOrEqual(5);
    expect(view.sections[0]?.content?.length ?? 0).toBeLessThanOrEqual(170);
    expect(view.sections.find((section) => section.kind === 'tags')?.tags?.length ?? 0).toBeLessThanOrEqual(12);
    expect(view.sections.find((section) => section.kind === 'list')?.bullets?.length ?? 0).toBeLessThanOrEqual(4);
    expect(view.sections.find((section) => section.kind === 'experience')?.items?.length ?? 0).toBeLessThanOrEqual(3);
    expect(view.sections.find((section) => section.kind === 'experience')?.items?.[0]?.bullets?.length ?? 0).toBeLessThanOrEqual(4);
    expect(view.sections.find((section) => section.kind === 'experience')?.items?.[0]?.bullets?.[0]?.length ?? 0).toBeLessThanOrEqual(68);
  });

  it('preserves manually edited draft content for the workbench preview', () => {
    const profile = createProfile();
    const bucket = createBucket();
    const manualText = '这是用户手动补充的完整经历内容，不能在预览前被省略号截断。'.repeat(8);
    const draft = createDraft(profile.id, bucket.id, {
      sections: [{ title: '职业简介', kind: 'paragraph', content: manualText }]
    });

    const view = createResumeViewModel(bucket, [createJob('job-1', 'React 前端工程师', ['React'])], profile, draft, {
      preserveDraftContent: true
    });

    expect(view.sections[0]?.content).toBe(manualText);
  });

  it('filters placeholder education instead of rendering fake school or major text', () => {
    const profile = createProfile();
    const bucket = createBucket();
    const draft = createDraft(profile.id, bucket.id, {
      educationExperiences: ['本科（相关专业）', '某某大学 · 本科', '相关证书', '浙江科技学院 · 信息与计算科学 · 本科']
    });

    const view = createResumeViewModel(bucket, [createJob('job-1', 'React 前端工程师', ['React'])], profile, draft);

    expect(view.educationExperiences).toEqual(['浙江科技学院 · 信息与计算科学 · 本科']);
  });
});

describe('resume templates', () => {
  it('registers the selected visual templates from the active reference sources', () => {
    const templates = listResumeTemplates();

    expect(templates.map((template) => template.id)).toEqual([
      'local-guojin-hongfeng',
      'orbit-color-4',
      'orbit-color-6'
    ]);
    expect(templates.filter((template) => template.hasPhoto)).toHaveLength(3);
    expect(templates.filter((template) => !template.hasPhoto)).toHaveLength(0);
    expect(templates.every((template) => template.thumbnailDataUrl.startsWith('data:image/svg+xml'))).toBe(true);
  });
});

describe('createResumeFilename', () => {
  it('sanitizes bucket names and preserves image format', () => {
    const bucket = {
      name: '前端/React:高级版'
    } as ResumeBucket;

    expect(createResumeFilename(bucket, 'png')).toBe('前端-React-高级版-resume.png');
    expect(createResumeHtmlFilename(bucket)).toBe('前端-React-高级版-resume.html');
  });
});

function createProfile(): CandidateProfile {
  return {
    id: 'default-profile',
    name: '张三',
    age: '28',
    phone: '13800138000',
    email: 'zhangsan@example.com',
    currentCity: '上海',
    targetRoles: ['前端工程师'],
    targetCities: ['上海'],
    remotePreference: 'hybrid',
    salaryExpectation: '30k-45k',
    skills: ['React', 'TypeScript', '复杂表单'],
    strengths: ['能独立交付复杂前端模块'],
    workExperiences: ['2021-2024 负责企业级中后台前端开发，独立交付复杂表单与权限模块。'],
    projectExperiences: ['候选人管理系统：负责 React 架构、性能优化和组件抽象。'],
    educationExperiences: ['浙江科技学院 · 信息与计算科学 · 本科'],
    avoidKeywords: ['纯销售'],
    resumeSummary: '5 年前端开发经验，熟悉 React、TypeScript 和复杂业务系统。',
    createdAt: '2026-07-04T00:00:00.000Z',
    updatedAt: '2026-07-04T00:00:00.000Z'
  };
}

function createBucket(): ResumeBucket {
  return {
    id: 'bucket-frontend',
    name: '前端开发版',
    functionArea: '技术研发',
    roleFamily: '前端开发',
    specialization: 'React / TypeScript',
    jobIds: ['job-1'],
    sharedKeywords: ['React', 'TypeScript', '性能优化'],
    resumeAngle: '主打前端开发能力。',
    evidenceSummary: '该桶包含 1 条职位。',
    confidence: 0.86,
    createdAt: '2026-07-04T00:00:00.000Z',
    updatedAt: '2026-07-04T00:00:00.000Z'
  };
}

function createDraft(profileId: string, bucketId: string, patch: Partial<ResumeDraft>): ResumeDraft {
  return {
    id: 'draft-1',
    profileId,
    bucketId,
    title: '前端工程师',
    summary: 'AI 改写后的职业摘要。',
    skillGroups: [{ category: '前端能力', items: ['React', 'TypeScript'] }],
    workExperiences: [{ title: '企业级前端开发经历', bullets: ['负责复杂表单和权限模块交付。'] }],
    projectExperiences: [{ title: '候选人管理系统', bullets: ['完成组件抽象和性能优化。'] }],
    educationExperiences: ['浙江科技学院 · 信息与计算科学 · 本科'],
    targetJobs: [],
    keywords: ['React'],
    generatedAt: '2026-07-05T00:00:00.000Z',
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'test',
    ...patch
  };
}

function createJob(id: string, title: string, skills: string[]): Job {
  return {
    id,
    platform: 'zhilian',
    platformJobId: id.toUpperCase(),
    title,
    company: '示例科技',
    salary: '30K-45K',
    city: '上海',
    district: '徐汇区',
    education: '本科',
    experience: '3-5年',
    skills,
    description: `${title}，负责 React TypeScript 业务开发和性能优化。`,
    welfare: [],
    publishTime: '2026-07-04T00:00:00.000Z',
    url: `https://example.com/${id}`,
    detailCaptured: true,
    firstCapturedAt: '2026-07-04T00:00:00.000Z',
    lastUpdatedAt: '2026-07-04T00:00:00.000Z'
  };
}

function createAnalysis(
  jobId: string,
  patch: Partial<JobAnalysis> & Pick<JobAnalysis, 'roleType'>
): JobAnalysis {
  return {
    id: `${jobId}:default-profile:v1`,
    jobId,
    profileId: 'default-profile',
    scoreOverall: patch.scoreOverall ?? 4.2,
    recommendation: patch.recommendation ?? 'apply',
    roleType: patch.roleType,
    matchedSkills: patch.matchedSkills ?? ['React', 'TypeScript'],
    missingSkills: patch.missingSkills ?? [],
    hardStops: patch.hardStops ?? [],
    softGaps: patch.softGaps ?? [],
    strengths: patch.strengths ?? ['复杂业务交付'],
    risks: patch.risks ?? [],
    salaryFit: patch.salaryFit ?? 'ok',
    locationFit: patch.locationFit ?? 'match',
    summary: patch.summary ?? '适合投递。',
    nextAction: patch.nextAction ?? '准备简历。',
    confidence: patch.confidence ?? 'medium',
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1',
    analyzedAt: '2026-07-04T00:00:00.000Z'
  };
}
