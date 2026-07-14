import type { AiSettings, CandidateProfile, Job, JobAnalysis, ResumeDraft } from '../../shared/models/job';
import type { WorkbenchData } from '../types';

export function createMockWorkbenchData(): WorkbenchData {
  const jobs = [
    createJob('job-1', '高级产品设计师', '星云科技', '18-28K·14薪', '上海·浦东新区', ['Figma', '设计系统', '用户研究']),
    createJob('job-2', 'AI 产品经理', '云图智能', '20-32K', '上海·徐汇区', ['AI 产品', '业务流程', '用户研究']),
    createJob('job-3', '体验设计负责人', '微光软件', '25-35K', '杭州·西湖区', ['设计系统', '团队管理', 'Figma'])
  ];
  const analyses: Record<string, JobAnalysis | undefined> = {
    'job-1': createAnalysis('job-1', 4.3, 'apply'),
    'job-2': createAnalysis('job-2', 3.7, 'consider')
  };
  const profile: CandidateProfile = {
    id: 'default-profile',
    name: '林晓云',
    age: '28',
    phone: '138-0013-8000',
    email: 'lin.xiaoyun@example.com',
    currentCity: '上海',
    targetRoles: ['高级产品设计师'],
    targetCities: ['上海', '杭州'],
    remotePreference: 'hybrid',
    salaryExpectation: '20K - 30K',
    skills: ['Figma', '用户研究', '设计系统'],
    strengths: ['复杂业务梳理', '跨团队协作'],
    workExperiences: ['2022-2025 星云科技 · 产品设计师'],
    projectExperiences: ['企业 SaaS 设计系统升级'],
    educationExperiences: ['同济大学 · 工业设计 · 本科'],
    avoidKeywords: [],
    resumeSummary: '专注企业产品与设计系统，擅长把复杂业务转译成清晰体验。',
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-13T00:00:00.000Z'
  };
  const settings: AiSettings = {
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    apiKey: '',
    model: 'deepseek-chat'
  };
  return {
    state: {
      captureEnabled: true,
      autoHoverEnabled: false,
      stats: { totalJobs: jobs.length, detailJobs: 2, missingDetails: 1 },
      debug: { observedCaptureCount: 58, parsedRecordCount: 58, lastObservedUrl: '/api/search', lastObservedSource: 'fetch', lastError: '', recentObservedUrls: [] },
      analysis: { analyzedJobs: 2, applyCount: 1, considerCount: 1, skipCount: 0, providerLabel: 'DeepSeek', providerConfigured: false, profileConfigured: true, latestRun: null, latestSkillInsight: null }
    },
    jobs,
    analyses,
    profile,
    settings,
    appliedJobIds: [],
    resumeDrafts: {},
    resumeDocuments: {}
  };
}

function createJob(id: string, title: string, company: string, salary: string, city: string, skills: string[]): Job {
  return { id, platform: 'zhilian', platformJobId: id, title, company, salary, city, district: '', education: '本科', experience: '3-5年', skills, description: '负责产品体验和业务流程设计。', welfare: ['五险一金'], publishTime: '今天', url: `https://www.zhaopin.com/job/${id}`, detailCaptured: id !== 'job-3', firstCapturedAt: '2026-07-13T09:00:00.000Z', lastUpdatedAt: '2026-07-13T12:00:00.000Z' };
}

function createAnalysis(jobId: string, score: number, recommendation: JobAnalysis['recommendation']): JobAnalysis {
  return { id: `${jobId}-analysis`, jobId, profileId: 'default-profile', scoreOverall: score, recommendation, roleType: '产品设计', matchedSkills: ['Figma', '用户研究'], missingSkills: ['B 端增长'], hardStops: [], softGaps: ['行业经验待补充'], strengths: ['复杂业务梳理能力匹配'], risks: [], salaryFit: 'good', locationFit: 'match', summary: '岗位的产品设计和协作要求与当前画像匹配。', nextAction: '准备一版强调设计系统和业务落地的简历。', confidence: 'high', provider: 'demo', model: 'demo', promptVersion: 'demo', analyzedAt: '2026-07-13T12:00:00.000Z' };
}
