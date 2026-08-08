import type { Job } from '../../shared/models/job';

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

/**
 * 顶部工作台搜索支持多个空格分隔的关键词，要求每个关键词都命中同一职位。
 * 搜索范围覆盖职位、公司、技能及常用职位摘要字段。
 */
export function matchesJobSearch(job: Job, query: string): boolean {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;

  const searchableText = normalize([
    job.title,
    job.company,
    job.industry,
    job.salary,
    job.city,
    job.district,
    job.experience,
    job.education,
    job.description,
    ...job.skills
  ].filter(Boolean).join(' '));

  return terms.every((term) => searchableText.includes(term));
}

export function filterJobsBySearch(jobs: Job[], query: string): Job[] {
  return jobs.filter((job) => matchesJobSearch(job, query));
}
