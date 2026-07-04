import { describe, expect, it } from 'vitest';
import {
  buildResumeHtml,
  buildResumePlan,
  createResumeHtmlFilename,
  createResumeFilename,
  type ResumeBucket
} from '../../src/resume';
import type { CandidateProfile, Job, JobAnalysis } from '../../src/shared/models/job';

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

    const html = buildResumeHtml(bucket, [createJob('job-1', 'React 前端工程师', ['React'])], profile);

    expect(html).toContain('xmlns="http://www.w3.org/1999/xhtml"');
    expect(html).toContain('width:794px');
    expect(html).toContain('前端开发版');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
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
    targetRoles: ['前端工程师'],
    targetCities: ['上海'],
    remotePreference: 'hybrid',
    salaryExpectation: '30k-45k',
    skills: ['React', 'TypeScript', '复杂表单'],
    strengths: ['能独立交付复杂前端模块'],
    avoidKeywords: ['纯销售'],
    resumeSummary: '5 年前端开发经验，熟悉 React、TypeScript 和复杂业务系统。',
    createdAt: '2026-07-04T00:00:00.000Z',
    updatedAt: '2026-07-04T00:00:00.000Z'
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
