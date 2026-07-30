import { describe, expect, it } from 'vitest';
import {
  getProfileCompletion,
  getProfileModulePatch,
  getProfileModuleProgress,
  mergeProfileModulePatch,
  parseProfileEntries,
  serializeProfileEntries
} from '../../src/profile';
import type { CandidateProfileDraft } from '../../src/shared/models/job';

describe('modular candidate profile', () => {
  it('calculates pending, in-progress and completed states from facts', () => {
    const progress = getProfileModuleProgress({
      ...createProfileDraft(),
      name: '林晓云',
      currentCity: '上海',
      targetRoles: ['产品设计师'],
      skills: ['Figma']
    });

    expect(progress.find((item) => item.id === 'personal')?.status).toBe('in_progress');
    expect(progress.find((item) => item.id === 'skills')?.status).toBe('in_progress');
    expect(progress.find((item) => item.id === 'work')?.status).toBe('pending');
  });

  it('marks modules complete only when their required facts exist', () => {
    const profile = createProfileDraft({
      name: '林晓云',
      email: 'lin@example.com',
      currentCity: '上海',
      targetRoles: ['产品设计师'],
      workExperiences: ['2022-2025 某科技公司 产品设计师'],
      projectExperiences: ['企业 SaaS 设计系统升级'],
      educationExperiences: ['同济大学 工业设计 本科'],
      skills: ['Figma', '用户研究'],
      strengths: ['复杂业务梳理'],
      resumeSummary: '专注企业产品与设计系统。'
    });

    expect(getProfileCompletion(profile)).toEqual({ completed: 6, total: 6, percentage: 100 });
  });

  it('extracts and merges only fields owned by the selected module', () => {
    const profile = createProfileDraft({
      name: '林晓云',
      skills: ['Figma']
    });

    expect(getProfileModulePatch(profile, 'skills')).toEqual({
      skills: ['Figma'],
      strengths: [],
      avoidKeywords: []
    });

    const merged = mergeProfileModulePatch(profile, 'skills', {
      name: '不应覆盖',
      skills: ['Figma', '用户研究'],
      strengths: ['结构化表达']
    });

    expect(merged.name).toBe('林晓云');
    expect(merged.skills).toEqual(['Figma', '用户研究']);
    expect(merged.strengths).toEqual(['结构化表达']);
  });

  it('keeps the profile photo in the personal module patch', () => {
    const profile = createProfileDraft({ profilePhotoDataUrl: 'data:image/png;base64,photo' });

    expect(getProfileModulePatch(profile, 'personal').profilePhotoDataUrl).toBe('data:image/png;base64,photo');
  });

  it('preserves multiple multi-line projects with an explicit separator', () => {
    const projects = [
      '实验室排单系统｜2025.05—2025.10｜产品负责人\n梳理需求并设计状态机',
      '独立软件项目集｜2025—至今｜独立开发者\n完成需求、开发和交付'
    ];
    const serialized = serializeProfileEntries(projects);

    expect(serialized).toContain('\n\n---\n\n');
    expect(parseProfileEntries(serialized)).toEqual(projects);
  });
});

function createProfileDraft(patch: Partial<CandidateProfileDraft> = {}): CandidateProfileDraft {
  return {
    name: undefined,
    profilePhotoDataUrl: undefined,
    age: undefined,
    phone: undefined,
    email: undefined,
    currentCity: undefined,
    targetRoles: [],
    targetCities: [],
    remotePreference: 'any',
    salaryExpectation: undefined,
    skills: [],
    strengths: [],
    workExperiences: [],
    projectExperiences: [],
    educationExperiences: [],
    avoidKeywords: [],
    resumeSummary: '',
    ...patch
  };
}
