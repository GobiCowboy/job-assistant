import { describe, expect, it } from 'vitest';
import { filterJobsBySearch, matchesJobSearch } from '../../src/workbench/utils/job-search';
import type { Job } from '../../src/shared/models/job';

const baseJob: Job = {
  id: 'job-1',
  platform: 'boss',
  platformJobId: 'boss-1',
  title: '前端工程师',
  company: '星河科技',
  salary: '20-30K',
  city: '上海',
  district: '浦东新区',
  education: '本科',
  experience: '3-5年',
  skills: ['React', 'TypeScript'],
  description: '负责招聘平台前端开发',
  welfare: [],
  publishTime: '',
  url: '',
  detailCaptured: true,
  firstCapturedAt: '',
  lastUpdatedAt: ''
};

describe('workbench job search', () => {
  it('matches title, company, skill, and multiple terms', () => {
    expect(matchesJobSearch(baseJob, '前端')).toBe(true);
    expect(matchesJobSearch(baseJob, 'typescript')).toBe(true);
    expect(matchesJobSearch(baseJob, '星河 上海')).toBe(true);
    expect(matchesJobSearch(baseJob, '星河 北京')).toBe(false);
  });

  it('returns all jobs for an empty query and only matching jobs otherwise', () => {
    const other = { ...baseJob, id: 'job-2', title: '产品经理', company: '远山软件', skills: ['Axure'] };
    expect(filterJobsBySearch([baseJob, other], '  ')).toHaveLength(2);
    expect(filterJobsBySearch([baseJob, other], 'React')).toEqual([baseJob]);
  });
});
