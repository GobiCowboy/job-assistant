import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSkillInsight,
  createDefaultCandidateProfile,
  createJobAnalysisId,
  extractJsonObject,
  testAiProviderConnection
} from '../../src/analysis';
import type { AiSettings, Job, JobAnalysis } from '../../src/shared/models/job';

afterEach(() => vi.unstubAllGlobals());

describe('testAiProviderConnection', () => {
  it('sends a minimal completion request and accepts a model response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'OK' } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(testAiProviderConnection(createSettings())).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/v1/chat/completions',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('reports a provider error without accepting the configuration', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('invalid key', { status: 401 })));
    await expect(testAiProviderConnection(createSettings())).rejects.toThrow('连接失败（401）');
  });
});

describe('extractJsonObject', () => {
  it('parses raw JSON responses', () => {
    expect(extractJsonObject('{"scoreOverall":4.2}')).toEqual({
      scoreOverall: 4.2
    });
  });

  it('parses fenced JSON responses', () => {
    expect(
      extractJsonObject('```json\n{"recommendation":"apply","scoreOverall":4.5}\n```')
    ).toEqual({
      recommendation: 'apply',
      scoreOverall: 4.5
    });
  });
});

describe('buildSkillInsight', () => {
  it('aggregates required and missing skills', () => {
    const jobs: Job[] = [
      createJob('job-1', ['Python', 'FastAPI']),
      createJob('job-2', ['Python', 'Docker']),
      createJob('job-3', ['SQL'])
    ];
    const analyses: JobAnalysis[] = [
      createAnalysis('job-1', ['Docker']),
      createAnalysis('job-2', ['Kubernetes', 'Docker']),
      createAnalysis('job-3', [])
    ];

    const insight = buildSkillInsight(analyses, jobs, 'profile-1');

    expect(insight.jobCount).toBe(3);
    expect(insight.topRequiredSkills[0]).toMatchObject({
      skill: 'Python',
      count: 2,
      percentage: 66.7
    });
    expect(insight.topMissingSkills[0]).toMatchObject({
      skill: 'Docker',
      count: 2,
      percentage: 66.7
    });
    expect(insight.recommendedFocus).toContain('Docker');
  });
});

describe('createDefaultCandidateProfile', () => {
  it('creates an empty default profile', () => {
    const profile = createDefaultCandidateProfile();

    expect(profile.id).toBe('default-profile');
    expect(profile.remotePreference).toBe('any');
    expect(profile.skills).toEqual([]);
  });
});

describe('createJobAnalysisId', () => {
  it('builds a deterministic analysis id', () => {
    expect(createJobAnalysisId('job-1', 'profile-1', 'v1')).toBe('job-1:profile-1:v1');
  });
});

function createJob(id: string, skills: string[]): Job {
  return {
    id,
    platform: 'zhilian',
    platformJobId: id.toUpperCase(),
    title: 'AI 产品经理',
    company: '示例公司',
    salary: '20K-30K',
    city: '太原',
    district: '小店区',
    education: '本科',
    experience: '3-5年',
    skills,
    description: '负责 AI 产品设计与落地。',
    welfare: [],
    publishTime: '2026-07-03T00:00:00.000Z',
    url: `https://example.com/${id}`,
    detailCaptured: true,
    firstCapturedAt: '2026-07-03T00:00:00.000Z',
    lastUpdatedAt: '2026-07-03T00:00:00.000Z'
  };
}

function createAnalysis(jobId: string, missingSkills: string[]): JobAnalysis {
  return {
    id: `${jobId}:profile-1:v1`,
    jobId,
    profileId: 'profile-1',
    scoreOverall: 4.2,
    recommendation: 'apply',
    roleType: 'AI 产品经理',
    matchedSkills: ['产品设计'],
    missingSkills,
    hardStops: [],
    softGaps: [],
    strengths: ['独立交付'],
    risks: [],
    salaryFit: 'ok',
    locationFit: 'match',
    summary: '适合投递。',
    nextAction: '准备定制化简历。',
    confidence: 'medium',
    provider: 'deepseek',
    model: 'deepseek-chat',
    promptVersion: 'v1',
    analyzedAt: '2026-07-03T00:00:00.000Z'
  };
}

function createSettings(): AiSettings {
  return {
    providerId: 'custom',
    providerLabel: 'Custom',
    baseUrl: 'https://api.example.com/v1/',
    apiKey: 'test-key',
    model: 'test-model'
  };
}
