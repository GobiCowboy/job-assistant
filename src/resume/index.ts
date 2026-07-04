import type { CandidateProfile, Job, JobAnalysis } from '../shared/models/job';

export type ResumeStrategyKind = 'batch' | 'custom' | 'skip';
export type ResumeImageFormat = 'png';

export interface ResumeBucket {
  id: string;
  name: string;
  functionArea: string;
  roleFamily: string;
  specialization?: string;
  jobIds: string[];
  sharedKeywords: string[];
  resumeAngle: string;
  evidenceSummary: string;
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeStrategy {
  jobId: string;
  bucketId?: string;
  strategy: ResumeStrategyKind;
  bucketConfidence: number;
  customPriority: number;
  customizationLift: number;
  customizationCost: number;
  riskPenalty: number;
  reason: string;
  suggestedResumeAngle: string;
}

export interface ResumePlan {
  buckets: ResumeBucket[];
  strategies: ResumeStrategy[];
  customStrategies: ResumeStrategy[];
  batchJobCount: number;
}

interface BucketDraft {
  id: string;
  roleFamily: string;
  jobs: Job[];
  analyses: JobAnalysis[];
  keywords: Map<string, number>;
}

const RESUME_TEMPLATE_VERSION = 'v0.3.0-local-html-image-1';

export function buildResumePlan(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  profile: CandidateProfile | null
): ResumePlan {
  if (!profile) {
    return {
      buckets: [],
      strategies: [],
      customStrategies: [],
      batchJobCount: 0
    };
  }

  const analyzedJobs = jobs
    .map((job) => ({
      job,
      analysis: analyses[job.id]
    }))
    .filter((item): item is { job: Job; analysis: JobAnalysis } => Boolean(item.analysis));

  const draftById = new Map<string, BucketDraft>();

  for (const { job, analysis } of analyzedJobs) {
    if (analysis.recommendation === 'skip') {
      continue;
    }

    const roleFamily = normalizeRoleFamily(analysis.roleType || job.title);
    const id = createBucketId(roleFamily);
    const draft =
      draftById.get(id) ??
      ({
        id,
        roleFamily,
        jobs: [],
        analyses: [],
        keywords: new Map<string, number>()
      } satisfies BucketDraft);

    draft.jobs.push(job);
    draft.analyses.push(analysis);
    for (const keyword of extractKeywords(job, analysis, profile)) {
      draft.keywords.set(keyword, (draft.keywords.get(keyword) ?? 0) + 1);
    }
    draftById.set(id, draft);
  }

  const now = new Date().toISOString();
  const buckets = [...draftById.values()]
    .map((draft) => createBucketFromDraft(draft, now))
    .sort((left, right) => right.jobIds.length - left.jobIds.length || right.confidence - left.confidence);
  const bucketMap = new Map(buckets.map((bucket) => [bucket.id, bucket]));
  const strategies = analyzedJobs.map(({ job, analysis }) => {
    const roleFamily = normalizeRoleFamily(analysis.roleType || job.title);
    const bucketId = analysis.recommendation === 'skip' ? undefined : createBucketId(roleFamily);
    const bucket = bucketId ? bucketMap.get(bucketId) : undefined;
    return createStrategy(job, analysis, profile, bucket);
  });
  const customStrategies = strategies
    .filter((strategy) => strategy.strategy === 'custom')
    .sort((left, right) => right.customPriority - left.customPriority);

  return {
    buckets,
    strategies,
    customStrategies,
    batchJobCount: strategies.filter((strategy) => strategy.strategy === 'batch').length
  };
}

export function buildResumeHtml(bucket: ResumeBucket, jobs: Job[], profile: CandidateProfile): string {
  const bucketJobs = jobs.filter((job) => bucket.jobIds.includes(job.id)).slice(0, 5);
  const targetRoles = profile.targetRoles.length > 0 ? profile.targetRoles.join(' / ') : bucket.roleFamily;
  const targetCities = profile.targetCities.length > 0 ? profile.targetCities.join(' / ') : '城市不限';
  const headline = `${targetRoles} · ${bucket.name}`;
  const summary = profile.resumeSummary.trim() || bucket.resumeAngle;
  const skills = pickUnique([...bucket.sharedKeywords, ...profile.skills]).slice(0, 12);
  const strengths = pickUnique(profile.strengths).slice(0, 5);

  return `
    <div xmlns="http://www.w3.org/1999/xhtml" style="${sheetStyle()}">
      <div style="display:flex;justify-content:space-between;gap:28px;align-items:flex-start;">
        <div>
          <p style="${kickerStyle()}">JOBSYNC RESUME</p>
          <h1 style="margin:8px 0 0;font-size:36px;line-height:1.05;color:#101b2d;">${escapeHtml(
            profile.name || '候选人'
          )}</h1>
          <p style="margin:12px 0 0;font-size:18px;line-height:1.45;color:#00677a;font-weight:700;">${escapeHtml(
            headline
          )}</p>
        </div>
        <div style="min-width:190px;padding:16px 18px;border-radius:18px;background:#e5f4f7;color:#00677a;text-align:right;">
          <p style="margin:0;font-size:13px;font-weight:700;">目标城市</p>
          <p style="margin:8px 0 0;font-size:16px;line-height:1.45;color:#101b2d;">${escapeHtml(targetCities)}</p>
          <p style="margin:14px 0 0;font-size:13px;font-weight:700;">简历桶</p>
          <p style="margin:8px 0 0;font-size:16px;line-height:1.45;color:#101b2d;">${escapeHtml(bucket.name)}</p>
        </div>
      </div>

      <section style="${sectionStyle()}">
        <h2 style="${sectionTitleStyle()}">摘要</h2>
        <p style="${bodyTextStyle()}">${escapeHtml(summary)}</p>
      </section>

      <section style="${sectionStyle()}">
        <h2 style="${sectionTitleStyle()}">核心关键词</h2>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${skills.map((skill) => `<span style="${pillStyle()}">${escapeHtml(skill)}</span>`).join('')}
        </div>
      </section>

      <section style="${sectionStyle()}">
        <h2 style="${sectionTitleStyle()}">优势卖点</h2>
        <ul style="${listStyle()}">
          ${(strengths.length > 0 ? strengths : [bucket.resumeAngle, bucket.evidenceSummary])
            .map((item) => `<li style="${listItemStyle()}">${escapeHtml(item)}</li>`)
            .join('')}
        </ul>
      </section>

      <section style="${sectionStyle()}">
        <h2 style="${sectionTitleStyle()}">目标职位证据</h2>
        <ul style="${listStyle()}">
          ${bucketJobs
            .map(
              (job) =>
                `<li style="${listItemStyle()}"><strong>${escapeHtml(job.title)}</strong> · ${escapeHtml(
                  job.company || '未知公司'
                )} · ${escapeHtml(job.salary || '薪资未知')}</li>`
            )
            .join('')}
        </ul>
      </section>

      <div style="position:absolute;left:54px;right:54px;bottom:40px;border-top:1px solid #e3e9f3;padding-top:14px;display:flex;justify-content:space-between;color:#52617a;font-size:12px;">
        <span>Generated by Job Collector ${RESUME_TEMPLATE_VERSION}</span>
        <span>${escapeHtml(new Date().toLocaleDateString('zh-CN'))}</span>
      </div>
    </div>
  `;
}

export function buildResumeHtmlDocument(bucket: ResumeBucket, jobs: Job[], profile: CandidateProfile): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<title>${escapeHtml(bucket.name)} - 简历</title>`,
    '<style>',
    'body{margin:0;background:#f5f7fc;padding:24px;}',
    '@media print{body{background:#fff;padding:0;} .resume-print-page{box-shadow:none!important;margin:0!important;}}',
    '.resume-print-page{margin:0 auto;box-shadow:0 18px 48px rgba(20,36,66,.12);}',
    '</style>',
    '</head>',
    '<body>',
    `<div class="resume-print-page" style="width:794px;height:1123px;">${buildResumeHtml(bucket, jobs, profile)}</div>`,
    '</body>',
    '</html>'
  ].join('');
}

export function createResumeFilename(bucket: ResumeBucket, format: ResumeImageFormat): string {
  return `${sanitizeFilename(bucket.name)}-resume.${format}`;
}

export function createResumeHtmlFilename(bucket: ResumeBucket): string {
  return `${sanitizeFilename(bucket.name)}-resume.html`;
}

function createBucketFromDraft(draft: BucketDraft, now: string): ResumeBucket {
  const sharedKeywords = [...draft.keywords.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 8)
    .map(([keyword]) => keyword);
  const confidence = roundScore(
    draft.analyses.reduce((sum, analysis) => sum + confidenceToScore(analysis.confidence), 0) /
      Math.max(draft.analyses.length, 1)
  );

  return {
    id: draft.id,
    name: `${draft.roleFamily}版`,
    functionArea: inferFunctionArea(draft.roleFamily, sharedKeywords),
    roleFamily: draft.roleFamily,
    specialization: sharedKeywords.slice(0, 3).join(' / ') || undefined,
    jobIds: draft.jobs.map((job) => job.id),
    sharedKeywords,
    resumeAngle: buildResumeAngle(draft.roleFamily, sharedKeywords),
    evidenceSummary: `该桶包含 ${draft.jobs.length} 条职位，主要围绕 ${sharedKeywords.slice(0, 4).join('、') || draft.roleFamily} 展开。`,
    confidence,
    createdAt: now,
    updatedAt: now
  };
}

function createStrategy(
  job: Job,
  analysis: JobAnalysis,
  profile: CandidateProfile,
  bucket?: ResumeBucket
): ResumeStrategy {
  const matchScore = analysis.scoreOverall / 5;
  const opportunityValue = calculateOpportunityValue(analysis);
  const customizationLift = calculateCustomizationLift(analysis, bucket);
  const riskPenalty = calculateRiskPenalty(analysis);
  const customizationCost = calculateCustomizationCost(job, analysis, profile);
  const customPriority = roundScore(
    matchScore * 0.35 +
      opportunityValue * 0.25 +
      customizationLift * 0.25 -
      riskPenalty * 0.1 -
      customizationCost * 0.05
  );
  const bucketConfidence = bucket ? calculateBucketConfidence(job, analysis, bucket) : 0;
  const strategy =
    analysis.recommendation === 'skip' || riskPenalty >= 0.55
      ? 'skip'
      : customPriority >= 0.75 && matchScore >= 0.65 && riskPenalty < 0.35
        ? 'custom'
        : 'batch';

  return {
    jobId: job.id,
    bucketId: bucket?.id,
    strategy,
    bucketConfidence,
    customPriority,
    customizationLift,
    customizationCost,
    riskPenalty,
    reason: buildStrategyReason(strategy, job, analysis, bucket),
    suggestedResumeAngle: bucket?.resumeAngle ?? analysis.nextAction
  };
}

function normalizeRoleFamily(value: string): string {
  return (
    value
      .replace(/[（(].*?[)）]/g, '')
      .replace(/高级|资深|初级|中级|实习|专家|主管|经理/g, '')
      .replace(/\s+/g, '')
      .trim() || '通用岗位'
  );
}

function createBucketId(roleFamily: string): string {
  return `bucket-${roleFamily.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')}`;
}

function extractKeywords(job: Job, analysis: JobAnalysis, profile: CandidateProfile): string[] {
  return pickUnique([
    ...job.skills,
    ...analysis.matchedSkills,
    ...analysis.strengths,
    ...profile.skills.filter((skill) => job.description.includes(skill) || job.skills.includes(skill))
  ]).slice(0, 12);
}

function calculateOpportunityValue(analysis: JobAnalysis): number {
  const recommendationBoost = analysis.recommendation === 'apply' ? 0.15 : analysis.recommendation === 'consider' ? 0.05 : 0;
  const salaryScore = analysis.salaryFit === 'good' ? 0.85 : analysis.salaryFit === 'ok' ? 0.65 : analysis.salaryFit === 'low' ? 0.3 : 0.45;
  const locationScore = analysis.locationFit === 'match' ? 0.1 : analysis.locationFit === 'acceptable' ? 0.05 : 0;
  return clampScore(salaryScore + recommendationBoost + locationScore);
}

function calculateCustomizationLift(analysis: JobAnalysis, bucket?: ResumeBucket): number {
  const hasUsefulGaps = analysis.softGaps.length > 0 || analysis.missingSkills.length > 0;
  const hasEvidence = analysis.matchedSkills.length > 0 || analysis.strengths.length > 0;
  const bucketLift = bucket && bucket.confidence < 0.72 ? 0.12 : 0;
  return clampScore((hasUsefulGaps && hasEvidence ? 0.72 : 0.48) + bucketLift);
}

function calculateRiskPenalty(analysis: JobAnalysis): number {
  const hardStopPenalty = Math.min(0.55, analysis.hardStops.length * 0.25);
  const riskPenalty = Math.min(0.25, analysis.risks.length * 0.06);
  const salaryPenalty = analysis.salaryFit === 'low' ? 0.16 : 0;
  const locationPenalty = analysis.locationFit === 'mismatch' ? 0.18 : 0;
  return clampScore(hardStopPenalty + riskPenalty + salaryPenalty + locationPenalty);
}

function calculateCustomizationCost(job: Job, analysis: JobAnalysis, profile: CandidateProfile): number {
  const missingPenalty = Math.min(0.45, analysis.missingSkills.length * 0.06);
  const detailPenalty = job.detailCaptured ? 0 : 0.15;
  const profilePenalty = profile.resumeSummary.trim() ? 0 : 0.2;
  return clampScore(missingPenalty + detailPenalty + profilePenalty);
}

function calculateBucketConfidence(job: Job, analysis: JobAnalysis, bucket: ResumeBucket): number {
  const keywordHits = bucket.sharedKeywords.filter((keyword) => {
    const source = `${job.title} ${job.description} ${job.skills.join(' ')} ${analysis.matchedSkills.join(' ')}`;
    return source.toLowerCase().includes(keyword.toLowerCase());
  }).length;
  const keywordScore = bucket.sharedKeywords.length > 0 ? keywordHits / bucket.sharedKeywords.length : 0.4;
  const confidenceScore = confidenceToScore(analysis.confidence);
  return roundScore(keywordScore * 0.55 + confidenceScore * 0.35 + Math.min(bucket.jobIds.length, 5) * 0.02);
}

function buildStrategyReason(
  strategy: ResumeStrategyKind,
  job: Job,
  analysis: JobAnalysis,
  bucket?: ResumeBucket
): string {
  if (strategy === 'skip') {
    return analysis.hardStops[0] || analysis.risks[0] || '该职位当前风险较高，暂不建议投入简历定制成本。';
  }

  if (strategy === 'custom') {
    return `“${job.title}”匹配度较高，且可通过突出 ${analysis.matchedSkills.slice(0, 3).join('、') || bucket?.roleFamily || '相关经历'} 提升命中率。`;
  }

  return `可使用“${bucket?.name ?? '通用'}”批量投递，核心卖点与该职位需求基本一致。`;
}

function buildResumeAngle(roleFamily: string, keywords: string[]): string {
  const keywordText = keywords.slice(0, 4).join('、');
  return keywordText ? `主打 ${roleFamily} 能力，突出 ${keywordText} 等关键词。` : `主打 ${roleFamily} 相关经验和稳定交付能力。`;
}

function inferFunctionArea(roleFamily: string, keywords: string[]): string {
  const source = `${roleFamily} ${keywords.join(' ')}`.toLowerCase();

  if (/react|前端|后端|java|python|开发|工程师|算法|数据/.test(source)) {
    return '技术研发';
  }

  if (/运营|内容|增长|电商|社媒|市场/.test(source)) {
    return '市场/运营';
  }

  if (/销售|商务|客户|bd/.test(source)) {
    return '销售/商务';
  }

  if (/质量|制程|供应链|生产|采购|检验/.test(source)) {
    return '制造/供应链';
  }

  return '通用职能';
}

function pickUnique(values: string[]): string[] {
  const seen = new Set<string>();

  return values
    .map((value) => value.trim())
    .filter((value) => {
      if (!value) {
        return false;
      }

      const key = value.toLowerCase();
      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
}

function confidenceToScore(confidence: JobAnalysis['confidence']): number {
  if (confidence === 'high') {
    return 0.9;
  }

  if (confidence === 'low') {
    return 0.45;
  }

  return 0.68;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function roundScore(value: number): number {
  return Math.round(clampScore(value) * 100) / 100;
}

function sanitizeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sheetStyle(): string {
  return [
    'position:relative',
    'width:794px',
    'height:1123px',
    'box-sizing:border-box',
    'padding:54px',
    'background:#ffffff',
    'color:#101b2d',
    'font-family:Avenir Next, PingFang SC, Helvetica Neue, sans-serif'
  ].join(';');
}

function kickerStyle(): string {
  return 'margin:0;color:#52617a;font-size:12px;letter-spacing:2px;font-weight:800';
}

function sectionStyle(): string {
  return 'margin-top:34px';
}

function sectionTitleStyle(): string {
  return 'margin:0 0 12px;color:#00677a;font-size:16px;line-height:1.2;border-bottom:2px solid #e5f4f7;padding-bottom:8px';
}

function bodyTextStyle(): string {
  return 'margin:0;color:#26344d;font-size:15px;line-height:1.8';
}

function pillStyle(): string {
  return 'display:inline-block;padding:8px 11px;border-radius:999px;background:#f5f7fc;border:1px solid #e3e9f3;color:#101b2d;font-size:13px;line-height:1';
}

function listStyle(): string {
  return 'margin:0;padding-left:20px;color:#26344d;font-size:14px;line-height:1.75';
}

function listItemStyle(): string {
  return 'margin:0 0 8px';
}
