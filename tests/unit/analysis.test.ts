import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeJobWithProvider,
  buildSkillInsight,
  createDefaultCandidateProfile,
  createJobAnalysisId,
  enhanceCandidateProfileModule,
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
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(String(request.body)) as Record<string, unknown>;
    expect(body.max_tokens).toBe(32);
  });

  it('accepts a successful DeepSeek response whose final content is empty', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{
        finish_reason: 'length',
        message: { content: null, reasoning_content: '正在判断如何回复' }
      }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(testAiProviderConnection(createDeepSeekSettings())).resolves.toBeUndefined();
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(String(request.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      max_tokens: 32,
      thinking: { type: 'disabled' }
    });
  });

  it('reports a provider error without accepting the configuration', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('invalid key', { status: 401 })));
    await expect(testAiProviderConnection(createSettings())).rejects.toThrow('连接失败（401）');
  });

  it('checks the managed wallet without sending a model', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      wallet: { accountId: 'acc_test', keyPrefix: 'test_prefix', balance: 12 },
      balances: [{ resource: 'job.assistant.credit', balance: 12 }]
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(testAiProviderConnection(createOfficialSettings())).resolves.toMatchObject({
      accountId: 'acc_test',
      keyPrefix: 'test_prefix',
      remainingCredits: 12
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://model.example.invalid/v1/wallet',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer official-key' }) })
    );
  });
});

describe('analyzeJobWithProvider', () => {
  it('uses the managed business endpoint without sending model or prompt fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      result: {
        scoreOverall: 4.2,
        recommendation: 'apply',
        roleType: 'AI 产品经理',
        matchedSkills: [],
        missingSkills: [],
        hardStops: [],
        softGaps: [],
        strengths: [],
        risks: [],
        salaryFit: 'ok',
        locationFit: 'match',
        summary: '适合投递',
        nextAction: '准备简历',
        confidence: 'high'
      }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const analysis = await analyzeJobWithProvider(createJob('job-1', []), createDefaultCandidateProfile(), createOfficialSettings());
    expect(analysis.model).toBe('managed');
    expect(fetchMock).toHaveBeenCalledWith(
    'https://model.example.invalid/v1/job-analysis',
      expect.objectContaining({ method: 'POST' })
    );
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(String(request.body)) as Record<string, unknown>;
    expect(body).toHaveProperty('job');
    expect(body).toHaveProperty('profile');
    expect(body).not.toHaveProperty('model');
    expect(body).not.toHaveProperty('messages');
  });

  it('reuses the request id for the same job and profile snapshot', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({
        result: {
          scoreOverall: 4.2,
          recommendation: 'apply',
          roleType: 'AI 产品经理',
          matchedSkills: [],
          missingSkills: [],
          hardStops: [],
          softGaps: [],
          strengths: [],
          risks: [],
          salaryFit: 'ok',
          locationFit: 'match',
          summary: '适合投递',
          nextAction: '准备简历',
          confidence: 'high'
        }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    vi.stubGlobal('fetch', fetchMock);
    const job = createJob('job-1', []);
    const profile = createDefaultCandidateProfile();

    await analyzeJobWithProvider(job, profile, createOfficialSettings());
    await analyzeJobWithProvider(job, profile, createOfficialSettings());

    const firstHeaders = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    const secondHeaders = fetchMock.mock.calls[1][1]?.headers as Record<string, string>;
    expect(firstHeaders['X-Request-Id']).toMatch(/^job-analysis-[a-f0-9]{64}$/);
    expect(secondHeaders['X-Request-Id']).toBe(firstHeaders['X-Request-Id']);
  });
});

describe('enhanceCandidateProfileModule with a custom API', () => {
  it('uses the unified module prompt and combines provider fragments into one project field', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            projectExperiences: [
              { content: '项目甲｜2025.01—2025.03｜负责人' },
              '梳理需求并完成测试交付。',
              '项目乙｜2025.04—2025.06｜开发者',
              '完成状态机和排单功能。'
            ]
          })
        }
      }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const patch = await enhanceCandidateProfileModule(
      'projects',
      '项目甲原文\n项目乙原文',
      createCustomProfileSettings()
    );

    expect(patch.projectExperiences).toEqual([
      '项目甲｜2025.01—2025.03｜负责人\n\n梳理需求并完成测试交付。\n\n项目乙｜2025.04—2025.06｜开发者\n\n完成状态机和排单功能。'
    ]);
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(request.headers).toMatchObject({ Authorization: 'Bearer custom-key' });
    const body = JSON.parse(String(request.body)) as {
      messages: Array<{ content: string }>;
    };
    expect(body.messages[0].content).toContain('所有项目内容合并为 projectExperiences 中唯一的一个字符串');
    expect(body.messages[0].content).toContain('禁止返回对象');
  });

  it('retries once with a stronger prompt when a custom API returns an empty module', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"workExperiences":[]}' } }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '{"workExperiences":["示例公司｜产品经理｜2023—至今\\n梳理需求并交付产品方案"]}' } }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const patch = await enhanceCandidateProfileModule(
      'work',
      '示例公司工作事实',
      createCustomProfileSettings()
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(patch.workExperiences).toEqual([
      '示例公司｜产品经理｜2023—至今\n梳理需求并交付产品方案'
    ]);
    const retryBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)) as {
      messages: Array<{ content: string }>;
    };
    expect(retryBody.messages[0].content).toContain('上一轮没有生成可用改写');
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

function createCustomProfileSettings(): AiSettings {
  return {
    providerId: 'custom',
    providerLabel: '自定义接口',
    baseUrl: 'https://custom.example.com/v1',
    apiKey: 'custom-key',
    model: 'custom-model'
  };
}

function createDeepSeekSettings(): AiSettings {
  return {
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'test-key',
    model: 'deepseek-v4-flash'
  };
}

function createOfficialSettings(): AiSettings {
  return {
    providerId: 'official',
    providerLabel: '求职助手次数',
    baseUrl: 'https://model.example.invalid/v1',
    apiKey: 'official-key',
    model: ''
  };
}
