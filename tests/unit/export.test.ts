import { describe, expect, it } from 'vitest';
import { exportAnalysisResultsAsJson, exportJobsAsJson } from '../../src/export';
import type { Job, JobAnalysis } from '../../src/shared/models/job';

describe('exportAnalysisResultsAsJson', () => {
  it('groups analysis results by delivery decision', () => {
    const jobs = [
      createJob('job-1', 'AI 产品经理'),
      createJob('job-2', '项目协调'),
      createJob('job-3', '电话销售'),
      createJob('job-4', '未分析职位')
    ];
    const analyses = {
      'job-1': createAnalysis('job-1', 'apply'),
      'job-2': createAnalysis('job-2', 'consider'),
      'job-3': createAnalysis('job-3', 'skip')
    };

    const payload = JSON.parse(exportAnalysisResultsAsJson(jobs, analyses)) as {
      counts: Record<string, number>;
      labels: Record<string, string>;
      focus: Array<{ jobId: string; analysis: { recommendationLabel: string } }>;
      consider: Array<{ jobId: string }>;
      skip: Array<{ jobId: string }>;
      pending: Array<{ jobId: string; analysis: null }>;
    };

    expect(payload.labels.focus).toBe('重点关注');
    expect(payload.counts).toMatchObject({
      focus: 1,
      consider: 1,
      skip: 1,
      pending: 1
    });
    expect(payload.focus[0]?.jobId).toBe('job-1');
    expect(payload.focus[0]?.analysis.recommendationLabel).toBe('重点关注');
    expect(payload.consider[0]?.jobId).toBe('job-2');
    expect(payload.skip[0]?.jobId).toBe('job-3');
    expect(payload.pending[0]).toMatchObject({ jobId: 'job-4', analysis: null });
  });
});

describe('exportJobsAsJson', () => {
  it('exports the standard Employee envelope instead of a bare job array', () => {
    const payload = JSON.parse(exportJobsAsJson([createJob('job-1', '产品经理')])) as {
      schemaVersion: number;
      source: string;
      exportType: string;
      exportedAt: string;
      jobs: Array<{ id: string; analysis: null }>;
    };

    expect(payload).toMatchObject({
      schemaVersion: 1,
      source: 'employee-extension',
      exportType: 'jobs'
    });
    expect(payload.exportedAt).toEqual(expect.any(String));
    expect(payload.jobs).toHaveLength(1);
    expect(payload.jobs[0]).toMatchObject({ id: 'job-1', analysis: null });
  });
});

function createJob(id: string, title: string): Job {
  return {
    id,
    platform: 'test',
    platformJobId: id,
    title,
    company: '测试公司',
    salary: '20k-30k',
    city: '上海',
    district: '徐汇',
    education: '本科',
    experience: '3-5年',
    skills: ['AI', '产品'],
    description: '岗位描述',
    welfare: [],
    publishTime: '2026-07-06',
    url: `https://example.com/jobs/${id}`,
    detailCaptured: true,
    firstCapturedAt: '2026-07-06T00:00:00.000Z',
    lastUpdatedAt: '2026-07-06T00:00:00.000Z'
  };
}

function createAnalysis(jobId: string, recommendation: JobAnalysis['recommendation']): JobAnalysis {
  return {
    id: `analysis-${jobId}`,
    jobId,
    profileId: 'profile-1',
    scoreOverall: recommendation === 'skip' ? 2.5 : 4.2,
    recommendation,
    roleType: '产品',
    matchedSkills: ['AI'],
    missingSkills: ['数据分析'],
    hardStops: [],
    softGaps: [],
    strengths: ['业务理解'],
    risks: ['行业经验不足'],
    salaryFit: 'ok',
    locationFit: 'match',
    summary: '匹配摘要',
    nextAction: '准备简历',
    confidence: 'medium',
    provider: 'test',
    model: 'test-model',
    promptVersion: 'test',
    analyzedAt: '2026-07-06T00:00:00.000Z'
  };
}
