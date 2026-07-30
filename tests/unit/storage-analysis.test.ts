import { describe, expect, it } from 'vitest';
import type { JobAnalysis } from '../../src/shared/models/job';
import { selectLatestJobAnalyses } from '../../src/storage';

describe('selectLatestJobAnalyses', () => {
  it('keeps the newest result when a failed placeholder and a real result share one job', () => {
    const placeholder = createAnalysis({
      id: 'job-1-analysis',
      analyzedAt: '2026-07-28T15:47:00.000Z',
      provider: 'demo',
      recommendation: 'skip'
    });
    const real = createAnalysis({
      id: 'job-1:default-profile:v0.2',
      analyzedAt: '2026-07-28T15:49:00.000Z',
      provider: 'official',
      recommendation: 'consider'
    });

    expect(selectLatestJobAnalyses([real, placeholder])).toEqual([real]);
    expect(selectLatestJobAnalyses([placeholder, real])).toEqual([real]);
  });

  it('prefers a real model result when timestamps are equal', () => {
    const placeholder = createAnalysis({ id: 'placeholder', provider: 'demo' });
    const real = createAnalysis({ id: 'real', provider: 'deepseek' });

    expect(selectLatestJobAnalyses([placeholder, real])).toEqual([real]);
  });
});

function createAnalysis(
  patch: Partial<JobAnalysis> & Pick<JobAnalysis, 'id' | 'provider'>
): JobAnalysis {
  const { id, provider, ...rest } = patch;
  return {
    id,
    jobId: 'job-1',
    profileId: 'default-profile',
    scoreOverall: 3.5,
    recommendation: 'consider',
    roleType: '实验室技术负责人',
    matchedSkills: [],
    missingSkills: [],
    hardStops: [],
    softGaps: [],
    strengths: [],
    risks: [],
    salaryFit: 'unknown',
    locationFit: 'match',
    summary: '真实分析',
    nextAction: '准备简历',
    confidence: 'medium',
    provider,
    model: provider === 'official' ? 'managed' : provider,
    promptVersion: 'test',
    analyzedAt: '2026-07-28T15:49:00.000Z',
    ...rest
  };
}
