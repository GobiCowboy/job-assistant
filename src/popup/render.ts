import type { AiSettings, CandidateProfile, Job, JobAnalysis, RuntimeStats, SkillInsight } from '../shared/models/job';
import type { RuntimeResponse } from '../shared/types/messages';
import { buildResumePlan, isResumeDraftReady, listResumeTemplates } from '../resume';
import {
  createEmptyProfile,
  escapeAttribute,
  escapeHtml,
  filterJobsByBucket,
  formatConfidence,
  formatRecommendation,
  joinLines,
  renderRemoteOptions,
  simplifyObservedUrl,
  sortJobsForAnalysis
} from './helpers';
import { uiState, type PopupTab } from './state';

export type RuntimeStatePayload = Extract<RuntimeResponse, { ok: true; stats: RuntimeStats }>;
export type JobsPayload = Extract<RuntimeResponse, { ok: true; jobs: Job[] }>;

export function renderApp(
  state: RuntimeStatePayload,
  jobsPayload: JobsPayload,
  profile: CandidateProfile | null,
  aiSettings: AiSettings
): string {
  const jobs = sortJobsForAnalysis(jobsPayload.jobs, jobsPayload.analyses);

  return `
    <div class="shell">
      ${renderAppHeader(state)}
      ${uiState.activeTab === 'settings' ? '' : renderTabs()}
      <div class="tab-stage">
        ${renderActiveTab(state, jobs, jobsPayload.analyses, profile, aiSettings)}
      </div>
    </div>
  `;
}

function renderAppHeader(state: RuntimeStatePayload): string {
  const refreshClass = uiState.activeTab === 'analysis' ? 'refresh-analysis-button' : 'refresh-state-button';

  return `
    <header class="app-header">
      <div class="app-brand-lockup">
        <img class="app-brand-mark" src="/icons/icon-128.png" alt="" aria-hidden="true" />
        <div class="app-brand-copy">
          <h1 class="app-brand">Job助手</h1>
          <span class="app-brand-subtitle">JOB ASSISTANT</span>
        </div>
      </div>
      <div class="app-tools" aria-label="全局工具">
        <div class="capture-toggle" title="${state.captureEnabled ? '采集开启' : '采集关闭'}">
          <span>采集</span>
          <button
            class="switch-button capture-switch ${state.captureEnabled ? 'switch-button-on' : ''}"
            type="button"
            aria-label="${state.captureEnabled ? '关闭采集' : '开启采集'}"
            aria-pressed="${state.captureEnabled ? 'true' : 'false'}"
          ><span></span></button>
        </div>
        <button class="tool-button ${refreshClass}" type="button" aria-label="刷新" title="刷新">
          <svg class="tool-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11a8 8 0 0 0-14.7-4L4 9" />
            <path d="M4 4v5h5" />
            <path d="M4 13a8 8 0 0 0 14.7 4L20 15" />
            <path d="M20 20v-5h-5" />
          </svg>
        </button>
        <button class="tool-button profile-settings-button" type="button" aria-label="个人画像" title="个人画像">
          <svg class="tool-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 12.4a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4Z" />
            <path d="M4.8 20.2c.8-3.8 3.4-5.8 7.2-5.8s6.4 2 7.2 5.8" />
          </svg>
        </button>
        <button class="tool-button api-settings-button" type="button" aria-label="API 设置" title="API 设置">
          <svg class="tool-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v2" />
            <path d="M12 19v2" />
            <path d="m4.93 4.93 1.41 1.41" />
            <path d="m17.66 17.66 1.41 1.41" />
            <path d="M3 12h2" />
            <path d="M19 12h2" />
            <path d="m6.34 17.66-1.41 1.41" />
            <path d="m19.07 4.93-1.41 1.41" />
            <circle cx="12" cy="12" r="4" />
          </svg>
        </button>
      </div>
    </header>
  `;
}

function renderTabs(): string {
  return `
    <nav class="tabs" aria-label="Popup tabs">
      ${renderTabButton('capture', '数据')}
      ${renderTabButton('analysis', 'AI 分析')}
      ${renderTabButton('resume', '简历策略')}
    </nav>
  `;
}

function renderTabButton(tab: PopupTab, label: string): string {
  return `
    <button
      class="tab-button ${uiState.activeTab === tab ? 'tab-button-active' : ''}"
      data-tab="${tab}"
      type="button"
    >${label}</button>
  `;
}

function renderActiveTab(
  state: RuntimeStatePayload,
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  profile: CandidateProfile | null,
  aiSettings: AiSettings
): string {
  if (uiState.activeTab === 'analysis') {
    return `<div class="tab-pane tab-pane-analysis">${renderAnalysisTab(state, jobs, analyses)}</div>`;
  }

  if (uiState.activeTab === 'settings') {
    return `<div class="tab-pane tab-pane-scroll">${renderSettingsTab(profile, aiSettings, state)}</div>`;
  }

  if (uiState.activeTab === 'resume') {
    return `<div class="tab-pane tab-pane-scroll">${renderResumeTab(jobs, analyses, profile)}</div>`;
  }

  return `<div class="tab-pane tab-pane-scroll">${renderCaptureTab(state, jobs, analyses)}</div>`;
}

function renderCaptureTab(
  state: RuntimeStatePayload,
  _jobs: Job[],
  _analyses: Record<string, JobAnalysis | undefined>
): string {
  return `
    <section class="page-workspace capture-workspace">
      ${renderCaptureHero(state)}
      ${renderStats(state.stats.totalJobs, state.stats.detailJobs, state.stats.missingDetails)}
      <section class="content-panel stack">
        <div class="section-heading">
          <div>
            <p class="section-kicker">快捷操作</p>
            <h3 class="section-title">导出与刷新</h3>
          </div>
          <span class="badge badge-neutral">安全操作</span>
        </div>
        <div class="button-row button-row-three">
          <button class="action-tile export-json-button" type="button">
            <span class="tile-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v5h5" /><path d="M10 12h5" /><path d="M10 16h5" /></svg></span><span>导出 JSON</span>
          </button>
          <button class="action-tile export-csv-button" type="button">
            <span class="tile-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3h14v18H5z" /><path d="M8 8h8" /><path d="M8 12h8" /><path d="M8 16h5" /></svg></span><span>导出 CSV</span>
          </button>
          <button class="action-tile refresh-state-button" type="button">
            <span class="tile-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.7-4L4 9" /><path d="M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.7 4L20 15" /><path d="M20 20v-5h-5" /></svg></span><span>同步数据</span>
          </button>
        </div>
      </section>
      <section class="content-panel danger-panel stack">
        <div class="section-heading">
          <div>
            <p class="section-kicker">危险操作</p>
            <h3 class="section-title">清空当前职位数据</h3>
          </div>
        </div>
        <p class="footer">会移除当前本地职位、解析记录和原始抓取数据，请只在确认要重置时使用。</p>
        <button class="button button-danger" id="clear-data" type="button">清空当前职位数据</button>
      </section>
    </section>
    ${renderDebugSection(state)}
  `;
}

function renderCaptureHero(state: RuntimeStatePayload): string {
  const coverage = state.stats.totalJobs > 0 ? Math.round((state.stats.detailJobs / state.stats.totalJobs) * 100) : 0;

  return `
    <section class="page-hero capture-hero">
      <h2 class="page-title">数据工作台</h2>
      <div class="hero-actions-right">
        <span class="status-pill">覆盖率 ${coverage}%</span>
        <button
          class="button button-primary button-compact hero-auto-fill"
          id="toggle-auto-enrich"
          type="button"
          ${state.captureEnabled ? '' : 'disabled'}
        >${state.autoHoverEnabled ? '停止补全' : '自动补全'}</button>
      </div>
    </section>
  `;
}

function renderAnalysisTab(
  state: RuntimeStatePayload,
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>
): string {
  const allCount = jobs.length;
  const analyzedCount = state.analysis.analyzedJobs;
  const bucketCounts = {
    pending: filterJobsByBucket(jobs, analyses, 'pending').length,
    apply: filterJobsByBucket(jobs, analyses, 'apply').length,
    consider: filterJobsByBucket(jobs, analyses, 'consider').length,
    skip: filterJobsByBucket(jobs, analyses, 'skip').length
  };
  const visibleJobs = filterJobsByBucket(jobs, analyses, uiState.activeAnalysisBucket);
  const visibleJobIds = new Set(visibleJobs.map((job) => job.id));
  const visibleSelectedCount = uiState.selectedJobIds.filter((jobId) => visibleJobIds.has(jobId)).length;

  const allVisibleExpanded =
    visibleJobs.length > 0 && visibleJobs.every((job) => uiState.expandedJobIds.includes(job.id));

  return `
    <section class="page-workspace analysis-workspace">
      ${renderPageHero({
        title: '职位分析台',
        meta: `已分析 ${analyzedCount}/${allCount}`,
        action: '<button class="button button-secondary button-compact export-analysis-json-button" type="button">导出 JSON</button>'
      })}
      ${renderSkillInsight(state.analysis.latestSkillInsight)}
      <div class="analysis-overview content-panel content-panel-tight">
        ${renderAnalysisBucketTabs(bucketCounts)}
        <button
          class="icon-button"
          id="toggle-expand-visible"
          type="button"
          aria-label="${allVisibleExpanded ? '收起当前列表' : '展开当前列表'}"
          title="${allVisibleExpanded ? '收起当前列表' : '展开当前列表'}"
        >⌄</button>
      </div>
      <div class="analysis-main">
        ${renderAnalysisJobs(visibleJobs, analyses)}
        ${renderAnalysisListActions(visibleJobs, visibleSelectedCount)}
      </div>
    </section>
    ${uiState.error ? `<section class="panel stack"><p class="footer">${escapeHtml(uiState.error)}</p></section>` : ''}
  `;
}

function renderAnalysisJobs(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>
): string {
  if (jobs.length === 0) {
    return `
      <div class="analysis-list-empty">
        <p class="footer">当前分类还没有职位。</p>
      </div>
    `;
  }

  return `
      <div class="job-list analysis-job-list">
        ${jobs
          .map((job) => {
            const expanded = uiState.expandedJobIds.includes(job.id);
            const selected = uiState.selectedJobIds.includes(job.id);
            const analysis = analyses[job.id];
            return `
              <article class="job-item ${expanded ? 'job-item-expanded' : ''}" data-job-id="${escapeAttribute(
                job.id
              )}">
                <div class="job-summary-row">
                  <label class="job-select job-select-block">
                    <input class="job-select-input" data-job-id="${job.id}" type="checkbox" ${selected ? 'checked' : ''} />
                    <span class="job-select-copy">
                      <span class="job-select-title">${escapeHtml(job.title || '未命名职位')}</span>
                    </span>
                  </label>
                  <div class="job-summary-side">
                    <span class="job-summary-salary">${escapeHtml(job.salary || '薪资未知')}</span>
                    <button class="icon-button expand-button" data-job-id="${job.id}" type="button" aria-expanded="${
                      expanded ? 'true' : 'false'
                    }" aria-label="${expanded ? '收起' : '展开'}">${expanded ? '▾' : '▸'}</button>
                  </div>
                </div>
                <div class="job-expanded-body" ${expanded ? '' : 'hidden'}>
                  <p class="job-company">${escapeHtml(job.company || '未知公司')}</p>
                  <p class="job-meta">${[job.city, job.district, job.experience, job.education]
                    .filter(Boolean)
                    .map(escapeHtml)
                    .join(' · ') || '字段待补充'}</p>
                  ${renderAnalysisSnippet(analysis)}
                  <div class="button-row">
                    <button class="button button-secondary analyze-job-button" data-job-id="${job.id}" type="button" ${
                      uiState.analyzingAll || uiState.analyzingSelected || uiState.analyzingJobId === job.id ? 'disabled' : ''
                    }>${uiState.analyzingJobId === job.id ? '分析中...' : analysis ? '重新分析' : '分析职位'}</button>
                    ${
                      job.url
                        ? `<a class="button button-link" href="${job.url}" target="_blank" rel="noreferrer">打开职位</a>`
                        : '<span></span>'
                    }
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
  `;
}

function renderAnalysisBucketTabs(counts: Record<'pending' | 'apply' | 'consider' | 'skip', number>): string {
  return `
    <div class="subtabs" aria-label="Analysis buckets">
      ${renderAnalysisBucketTab('pending', `未分析(${counts.pending})`)}
      ${renderAnalysisBucketTab('apply', `推荐(${counts.apply})`)}
      ${renderAnalysisBucketTab('consider', `考虑(${counts.consider})`)}
      ${renderAnalysisBucketTab('skip', `跳过(${counts.skip})`)}
    </div>
  `;
}

function renderAnalysisBucketTab(bucket: 'pending' | 'apply' | 'consider' | 'skip', label: string): string {
  return `
    <button
      class="subtab-button ${uiState.activeAnalysisBucket === bucket ? 'subtab-button-active' : ''}"
      data-analysis-bucket="${bucket}"
      type="button"
    >${label}</button>
  `;
}

function renderAnalysisListActions(jobs: Job[], visibleSelectedCount: number): string {
  const allSelected = jobs.length > 0 && visibleSelectedCount === jobs.length;
  const isPending = uiState.activeAnalysisBucket === 'pending';

  return `
    <div class="list-actions">
      <label class="select-all-control" aria-label="${allSelected ? '取消全选' : '全选当前列表'}" title="${
        allSelected ? '取消全选' : '全选当前列表'
      }">
        <input id="toggle-select-visible-checkbox" type="checkbox" ${allSelected ? 'checked' : ''} />
      </label>
      <div class="list-actions-copy">
        <p class="list-actions-title">全选 <span>${visibleSelectedCount}/${jobs.length || 0}</span></p>
      </div>
      ${
        isPending
          ? `<button class="button button-primary" id="analyze-selected" type="button" ${
              visibleSelectedCount === 0 || uiState.analyzingAll || uiState.analyzingSelected ? 'disabled' : ''
            }>${uiState.analyzingSelected ? '分析中...' : '分析'}</button>`
          : `<button class="button button-danger" id="clear-selected-analysis" type="button" ${
              visibleSelectedCount === 0 ? 'disabled' : ''
            }>清空数据</button>`
      }
    </div>
  `;
}

function getBucketLabel(bucket: 'pending' | 'apply' | 'consider' | 'skip'): string {
  if (bucket === 'pending') {
    return '未分析';
  }

  if (bucket === 'apply') {
    return '推荐';
  }

  if (bucket === 'consider') {
    return '考虑';
  }

  return '跳过';
}

function renderResumeTab(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  profile: CandidateProfile | null
): string {
  if (!profile || !profile.resumeSummary.trim()) {
    return `
      <section class="page-workspace stack resume-workspace">
        ${renderPageHero({
          title: '简历策略',
          meta: '需要画像'
        })}
        <section class="content-panel stack">
          <h3 class="section-title">先补个人画像</h3>
          <p class="footer">简历图片需要候选人摘要、技能和目标方向。请先点右上角人形图标补齐个人画像。</p>
        </section>
      </section>
    `;
  }

  const analyzedCount = jobs.filter((job) => Boolean(analyses[job.id])).length;

  if (analyzedCount === 0) {
    return `
      <section class="page-workspace stack resume-workspace">
        ${renderPageHero({
          title: '简历策略',
          meta: '等待分析'
        })}
        <section class="content-panel stack">
          <h3 class="section-title">先完成 AI 分析</h3>
          <p class="footer">简历桶基于已分析职位生成。请先到 AI 分析页完成一批职位分析，再回来生成图片简历。</p>
        </section>
      </section>
    `;
  }

  if (!uiState.resumePlanGenerated) {
    return `
      <section class="page-workspace stack resume-workspace">
        ${renderPageHero({
          title: '简历策略',
          meta: '待生成'
        })}
        <section class="content-panel stack">
          <h3 class="section-title">生成简历桶</h3>
          <p class="footer">简历策略会基于 ${analyzedCount} 条已分析职位生成简历桶、重点定制建议和图片简历模板。点击后才会生成，不会自动刷新覆盖。</p>
          <button class="button button-primary" id="generate-resume-plan" type="button">生成简历策略</button>
        </section>
      </section>
    `;
  }

  const plan = buildResumePlan(jobs, analyses, profile);

  if (plan.buckets.length === 0) {
    return `
      <section class="page-workspace stack resume-workspace">
        ${renderPageHero({
          title: '简历策略',
          meta: '等待分析'
        })}
        <section class="content-panel stack">
          <h3 class="section-title">先完成 AI 分析</h3>
          <p class="footer">简历桶基于已分析职位生成。请先到 AI 分析页完成一批职位分析，再回来生成图片简历。</p>
        </section>
      </section>
    `;
  }

  return `
    <section class="page-workspace stack resume-workspace">
      ${renderPageHero({
        title: '简历策略',
        meta: `${plan.buckets.length} 个桶`,
        secondaryMeta: `重点定制 ${plan.customStrategies.length}`
      })}
      <section class="resume-summary-grid">
        <div class="resume-summary-card">
          <span>可批量投</span>
          <strong>${plan.batchJobCount}</strong>
        </div>
        <div class="resume-summary-card">
          <span>可下载简历</span>
          <strong>${plan.buckets.length}</strong>
        </div>
        <div class="resume-summary-card">
          <span>重点定制</span>
          <strong>${plan.customStrategies.length}</strong>
        </div>
      </section>
      ${renderResumeTemplatePicker()}
      <section class="stack">
        ${plan.buckets.map((bucket) => renderResumeBucketCard(bucket, jobs)).join('')}
      </section>
      ${renderCustomResumeList(plan.customStrategies, jobs)}
      ${uiState.error ? `<section class="panel stack"><p class="footer">${escapeHtml(uiState.error)}</p></section>` : ''}
    </section>
  `;
}

function renderResumeTemplatePicker(): string {
  return `
    <section class="content-panel stack resume-template-panel">
      <div class="section-heading-row">
        <h3 class="section-title">选择模板</h3>
      </div>
      <div class="resume-template-grid">
        ${listResumeTemplates()
          .map((template) => {
            const selected = uiState.selectedResumeTemplateId === template.id;

            return `
              <button class="resume-template-card ${selected ? 'resume-template-card-active' : ''}" data-resume-template-id="${escapeAttribute(
                template.id
              )}" type="button" aria-pressed="${selected ? 'true' : 'false'}">
                <img src="${escapeAttribute(template.thumbnailDataUrl)}" alt="${escapeAttribute(template.name)}" />
                <span>${escapeHtml(template.name)}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderResumeBucketCard(bucket: ReturnType<typeof buildResumePlan>['buckets'][number], jobs: Job[]): string {
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const resumeDraft = uiState.resumeDrafts[bucket.id];
  const resumeDraftReady = isResumeDraftReady(resumeDraft, bucket.id);
  const isGenerating = uiState.generatingResumeBucketId === bucket.id;
  const isBucketCollapsed = !uiState.expandedResumeBucketIds.includes(bucket.id);
  const areJobsCollapsed = !uiState.expandedResumeJobsBucketIds.includes(bucket.id);
  const intro = resumeDraftReady ? resumeDraft.summary : bucket.resumeAngle;
  const keywords = (resumeDraftReady ? resumeDraft.keywords : bucket.sharedKeywords).slice(0, 4);
  const bucketJobs = bucket.jobIds
    .map((jobId) => jobById.get(jobId))
    .filter((job): job is Job => Boolean(job))
    .sort((left, right) => {
      const leftApplied = uiState.appliedJobIds.includes(left.id);
      const rightApplied = uiState.appliedJobIds.includes(right.id);

      if (leftApplied !== rightApplied) {
        return leftApplied ? 1 : -1;
      }

      return right.lastUpdatedAt.localeCompare(left.lastUpdatedAt);
    });
  const appliedCount = bucketJobs.filter((job) => uiState.appliedJobIds.includes(job.id)).length;

  return `
    <article class="content-panel stack resume-bucket-card ${isBucketCollapsed ? 'resume-bucket-card-collapsed' : ''}">
      <button class="resume-bucket-topline resume-bucket-toggle" data-resume-bucket-id="${escapeAttribute(
        bucket.id
      )}" type="button" aria-expanded="${isBucketCollapsed ? 'false' : 'true'}">
        <span class="resume-bucket-title">${escapeHtml(bucket.name)}</span>
        <span class="badge ${resumeDraftReady ? 'badge-success' : 'badge-neutral'}">${
          resumeDraftReady ? '简历已生成' : '简历未生成'
        }</span>
        <span class="status-pill">${Math.round(bucket.confidence * 100)}%</span>
      </button>
        <div class="resume-bucket-body stack ${isBucketCollapsed ? 'is-hidden' : ''}" ${isBucketCollapsed ? 'hidden' : ''}>
          <div class="resume-bucket-section">
            <h4>简介</h4>
            <p>${escapeHtml(intro)}</p>
          </div>
          <div class="resume-bucket-section">
            <h4>关键词</h4>
            <div class="skill-pill-row resume-keywords">
              ${keywords.map((keyword) => `<span class="skill-pill">${escapeHtml(keyword)}</span>`).join('')}
            </div>
          </div>
          <section class="resume-bucket-jobs-panel ${areJobsCollapsed ? 'resume-bucket-jobs-panel-collapsed' : ''}">
            <button class="resume-bucket-jobs-heading resume-jobs-toggle" data-resume-bucket-id="${escapeAttribute(
              bucket.id
            )}" type="button" aria-expanded="${areJobsCollapsed ? 'false' : 'true'}">
              <h4>对应职位</h4>
              <strong data-resume-applied-count="${escapeAttribute(bucket.id)}">已投 ${appliedCount}/${
                bucketJobs.length
              }</strong>
            </button>
            <div class="resume-bucket-jobs ${areJobsCollapsed ? 'is-hidden' : ''}" ${areJobsCollapsed ? 'hidden' : ''}>
              ${bucketJobs.map((job) => renderResumeBucketJob(job)).join('')}
            </div>
          </section>
          <div class="button-row button-row-two">
            <button class="button button-primary generate-resume-draft" data-resume-bucket-id="${escapeAttribute(
              bucket.id
            )}" type="button" ${isGenerating ? 'disabled' : ''}>${
              isGenerating ? '生成中...' : resumeDraft ? '重新生成' : '生成'
            }</button>
            <button class="button button-secondary print-resume-pdf" data-resume-bucket-id="${escapeAttribute(
              bucket.id
            )}" type="button" ${resumeDraftReady ? '' : 'disabled'}>下载 PDF</button>
          </div>
        </div>
    </article>
  `;
}

function renderResumeBucketJob(job: Job): string {
  const applied = uiState.appliedJobIds.includes(job.id);

  return `
    <article class="resume-bucket-job ${applied ? 'resume-bucket-job-applied' : ''}" data-job-id="${escapeAttribute(
      job.id
    )}" data-applied="${applied ? 'true' : 'false'}">
      <div>
        <strong>${escapeHtml(job.title || '未命名职位')}</strong>
        <p>${escapeHtml([job.salary || '薪资未知', job.city || '地点未知'].join(' · '))}</p>
      </div>
      <div class="resume-job-actions">
        ${
          job.url
            ? `<a class="button button-link resume-job-link" href="${escapeAttribute(job.url)}" target="_blank" rel="noreferrer">打开</a>`
            : '<span class="badge badge-neutral">无链接</span>'
        }
        <label class="resume-applied-toggle">
          <input class="resume-applied-checkbox" data-job-id="${escapeAttribute(job.id)}" type="checkbox" ${
            applied ? 'checked' : ''
          } />
          <span>已投</span>
        </label>
      </div>
    </article>
  `;
}

function renderCustomResumeList(
  strategies: ReturnType<typeof buildResumePlan>['customStrategies'],
  jobs: Job[]
): string {
  if (strategies.length === 0) {
    return '';
  }

  const jobById = new Map(jobs.map((job) => [job.id, job]));

  return `
    <section class="content-panel stack">
      <div class="section-heading">
        <h3 class="section-title">重点定制</h3>
        <span class="badge">${strategies.length} 条</span>
      </div>
      <div class="stack">
        ${strategies
          .slice(0, 5)
          .map((strategy) => {
            const job = jobById.get(strategy.jobId);
            return `
              <article class="resume-custom-item">
                <strong>${escapeHtml(job?.title || '未知职位')}</strong>
                <span>${Math.round(strategy.customPriority * 100)}%</span>
                <p>${escapeHtml(strategy.reason)}</p>
              </article>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderSettingsTab(
  profile: CandidateProfile | null,
  aiSettings: AiSettings,
  state: RuntimeStatePayload
): string {
  const current = profile ?? createEmptyProfile();
  const profileStatus = state.analysis.profileConfigured ? '已完成' : '未完成';

  if (uiState.activeSettingsPanel === 'api') {
    return `
      <section class="page-workspace stack settings-panel">
        ${renderPageHero({
          title: '接口设置',
          meta: state.analysis.providerConfigured ? '接口可用' : '接口未配置',
          action: '<button class="button button-secondary button-compact back-home-button" type="button">返回首页</button>'
        })}
        <section class="content-panel stack">
          <p class="panel-caption">支持兼容 OpenAI Chat Completions 的接口</p>
          <form class="stack" id="ai-settings-form">
            <div class="field-grid">
              <label class="field">
                <span class="field-label">服务代号</span>
                <input class="field-control" name="providerId" type="text" value="${escapeAttribute(aiSettings.providerId)}" />
              </label>
              <label class="field">
                <span class="field-label">显示名称</span>
                <input class="field-control" name="providerLabel" type="text" value="${escapeAttribute(aiSettings.providerLabel)}" />
              </label>
            </div>
            <label class="field">
              <span class="field-label">接口地址</span>
              <input class="field-control" name="baseUrl" type="text" value="${escapeAttribute(aiSettings.baseUrl)}" />
            </label>
            <label class="field">
              <span class="field-label">模型名称</span>
              <input class="field-control" name="model" type="text" value="${escapeAttribute(aiSettings.model)}" />
            </label>
            <label class="field">
              <span class="field-label">API Key</span>
              <input class="field-control" name="apiKey" type="password" value="${escapeAttribute(aiSettings.apiKey)}" />
            </label>
            <button class="button button-secondary" id="save-ai-settings" type="submit" ${
              uiState.savingAiSettings ? 'disabled' : ''
            }>${uiState.savingAiSettings ? '保存中...' : '保存接口设置'}</button>
          </form>
        </section>
      </section>
      ${uiState.error ? `<section class="panel stack"><p class="footer">${escapeHtml(uiState.error)}</p></section>` : ''}
    `;
  }

  const profilePhotoDataUrl = uiState.profilePhotoTouched
    ? uiState.profilePhotoDataUrl
    : current.profilePhotoDataUrl || '';

  return `
    <section class="page-workspace stack settings-panel">
      ${renderPageHero({
        title: '个人画像',
        meta: profileStatus,
        action: '<button class="button button-secondary button-compact back-home-button" type="button">返回首页</button>'
      })}
      <section class="content-panel stack">
        ${uiState.notice ? `<p class="form-notice">${escapeHtml(uiState.notice)}</p>` : ''}
        <label class="field">
          <span class="field-label">自由描述</span>
          <textarea class="field-control field-area field-area-large" id="profile-assist-text" rows="4" placeholder="把你的经历、想找的岗位、城市偏好、薪资预期、优势和雷区一口气说给我。">${escapeHtml(
            uiState.profileAssistText
          )}</textarea>
        </label>
        <button class="button button-primary" id="enhance-profile" type="button" ${
          uiState.enhancingProfile ? 'disabled' : ''
        }>${uiState.enhancingProfile ? '拆解中...' : 'AI 拆解并润色'}</button>
        <form class="stack" id="profile-form">
          <input name="profilePhotoDataUrl" type="hidden" value="${escapeAttribute(profilePhotoDataUrl)}" />
          <section class="profile-photo-field">
            <div class="profile-photo-preview">
              ${
                profilePhotoDataUrl
                  ? `<img src="${escapeAttribute(profilePhotoDataUrl)}" alt="个人照片预览" />`
                  : '<span>照片</span>'
              }
            </div>
            <div class="stack">
              <label class="field">
                <span class="field-label">个人照片</span>
                <input class="field-control" id="profile-photo-input" accept="image/*" type="file" />
              </label>
              <button class="button button-secondary button-compact" id="clear-profile-photo" type="button">清除照片</button>
            </div>
          </section>
          <div class="field-grid">
            <label class="field">
              <span class="field-label">称呼</span>
              <input class="field-control" name="name" type="text" value="${escapeAttribute(current.name || '')}" />
            </label>
            <label class="field">
              <span class="field-label">年龄</span>
              <input class="field-control" name="age" type="text" value="${escapeAttribute(current.age || '')}" />
            </label>
          </div>
          <div class="field-grid">
            <label class="field">
              <span class="field-label">电话</span>
              <input class="field-control" name="phone" type="text" value="${escapeAttribute(current.phone || '')}" />
            </label>
            <label class="field">
              <span class="field-label">邮箱</span>
              <input class="field-control" name="email" type="email" value="${escapeAttribute(current.email || '')}" />
            </label>
          </div>
          <div class="field-grid">
            <label class="field">
              <span class="field-label">当前城市</span>
              <input class="field-control" name="currentCity" type="text" value="${escapeAttribute(current.currentCity || '')}" />
            </label>
            <label class="field">
              <span class="field-label">远程偏好</span>
              <select class="field-control" name="remotePreference">${renderRemoteOptions(current.remotePreference)}</select>
            </label>
          </div>
          <label class="field">
            <span class="field-label">目标岗位</span>
            <textarea class="field-control field-area" name="targetRoles" rows="2">${joinLines(current.targetRoles)}</textarea>
          </label>
          <label class="field">
            <span class="field-label">目标城市</span>
            <textarea class="field-control field-area" name="targetCities" rows="2">${joinLines(current.targetCities)}</textarea>
          </label>
          <label class="field">
            <span class="field-label">薪资预期</span>
            <input class="field-control" name="salaryExpectation" type="text" value="${escapeAttribute(
              current.salaryExpectation || ''
            )}" />
          </label>
          <label class="field">
            <span class="field-label">已有技能</span>
            <textarea class="field-control field-area" name="skills" rows="3">${joinLines(current.skills)}</textarea>
          </label>
          <label class="field">
            <span class="field-label">优势标签</span>
            <textarea class="field-control field-area" name="strengths" rows="2">${joinLines(current.strengths)}</textarea>
          </label>
          <label class="field">
            <span class="field-label">工作经历</span>
            <textarea class="field-control field-area field-area-large" name="workExperiences" rows="4" placeholder="每行一条，例如：2021-2024 负责某业务/团队/指标，带来什么结果。">${joinLines(
              current.workExperiences ?? []
            )}</textarea>
          </label>
          <label class="field">
            <span class="field-label">项目经历</span>
            <textarea class="field-control field-area field-area-large" name="projectExperiences" rows="4" placeholder="每行一条，例如：项目名称 + 你的角色 + 技术/方法 + 结果。">${joinLines(
              current.projectExperiences ?? []
            )}</textarea>
          </label>
          <label class="field">
            <span class="field-label">教育 / 证书</span>
            <textarea class="field-control field-area" name="educationExperiences" rows="2">${joinLines(
              current.educationExperiences ?? []
            )}</textarea>
          </label>
          <label class="field">
            <span class="field-label">避雷关键词</span>
            <textarea class="field-control field-area" name="avoidKeywords" rows="2">${joinLines(current.avoidKeywords)}</textarea>
          </label>
          <label class="field">
            <span class="field-label">简历摘要</span>
            <textarea class="field-control field-area field-area-large" name="resumeSummary" rows="4">${escapeHtml(
              current.resumeSummary
            )}</textarea>
          </label>
          <button class="button button-secondary" id="save-profile" type="submit" ${
            uiState.savingProfile ? 'disabled' : ''
          }>${uiState.savingProfile ? '保存中...' : '保存资料'}</button>
        </form>
      </section>
    </section>
    ${uiState.error ? `<section class="panel stack"><p class="footer">${escapeHtml(uiState.error)}</p></section>` : ''}
  `;
}

function renderPageHero({
  eyebrow,
  title,
  meta,
  secondaryMeta,
  subMeta,
  action
}: {
  eyebrow?: string;
  title: string;
  meta?: string;
  secondaryMeta?: string;
  subMeta?: string;
  action?: string;
}): string {
  return `
    <section class="page-hero">
      <div class="page-hero-copy">
        ${eyebrow ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}
        <div class="hero-title-row">
          <h2 class="page-title">${escapeHtml(title)}</h2>
          ${meta ? `<span class="status-pill">${escapeHtml(meta)}</span>` : ''}
          ${secondaryMeta ? `<span class="status-pill status-pill-accent">${escapeHtml(secondaryMeta)}</span>` : ''}
        </div>
        ${subMeta ? `<p class="page-summary">${escapeHtml(subMeta)}</p>` : ''}
      </div>
      ${action ? `<div class="page-hero-action">${action}</div>` : ''}
    </section>
  `;
}

function renderSkillInsight(skillInsight: SkillInsight | null): string {
  if (!skillInsight || skillInsight.jobCount === 0) {
    return `
      <div class="skill-summary skill-summary-compact">
        <p class="footer"><strong>高频技能：</strong>还没有技能统计。</p>
      </div>
    `;
  }

  const topSkills = skillInsight.topRequiredSkills.slice(0, 5);
  const recommendedFocus = skillInsight.recommendedFocus.slice(0, 3).join('、') || '暂无';

  return `
    <div class="skill-summary skill-summary-compact">
      <div class="skill-summary-inline">
        <span class="footer"><strong>高频技能：</strong></span>
        <div class="skill-pill-row">
          ${topSkills.map((item) => `<span class="skill-pill">${escapeHtml(item.skill)}</span>`).join('')}
        </div>
      </div>
      <p class="footer">优先补齐：${escapeHtml(recommendedFocus)}</p>
    </div>
  `;
}

function renderAnalysisSnippet(analysis?: JobAnalysis): string {
  if (!analysis) {
    return '<p class="job-analysis-empty">还没有 AI 分析结果。</p>';
  }

  const missingPreview = analysis.missingSkills.slice(0, 3).join('、') || '暂无明显缺口';

  return `
    <div class="analysis-chip-row">
      <span class="analysis-chip analysis-chip-${analysis.recommendation}">${formatRecommendation(analysis.recommendation)}</span>
      <span class="analysis-chip analysis-chip-score">${analysis.scoreOverall.toFixed(1)} 分</span>
      <span class="analysis-chip analysis-chip-confidence">${formatConfidence(analysis.confidence)}</span>
    </div>
    <p class="job-analysis-summary">${escapeHtml(analysis.summary)}</p>
    <p class="job-analysis-meta">缺口：${escapeHtml(missingPreview)}</p>
    <p class="job-analysis-meta">下一步：${escapeHtml(analysis.nextAction)}</p>
  `;
}

function renderStats(totalJobs: number, detailJobs: number, missingDetails: number): string {
  const completionRate = totalJobs > 0 ? Math.round((detailJobs / totalJobs) * 100) : 0;

  return `
    <div class="stats-grid">
      <div class="stat-card">
        <span class="stat-label">已保存职位</span>
        <span class="stat-value">${totalJobs}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">详情完整</span>
        <span class="stat-value">${detailJobs}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">待补详情</span>
        <span class="stat-value">${missingDetails}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">完整度</span>
        <span class="stat-value">${completionRate}%</span>
        <span class="stat-caption">${totalJobs === 0 ? '等待采集数据' : '当前列表详情覆盖率'}</span>
      </div>
    </div>
  `;
}

function renderDebugSection(state: RuntimeStatePayload): string {
  const recentObservedUrls = state.debug.recentObservedUrls.length
    ? `
        <div class="stack debug-list">
          ${state.debug.recentObservedUrls
            .map((url) => `<p class="debug-item" title="${url}">${simplifyObservedUrl(url)}</p>`)
            .join('')}
        </div>
      `
    : '<p class="footer">最近还没有累计到观测历史。</p>';

  return `
    <details class="panel debug-panel">
      <summary class="debug-summary">
        <span class="panel-title debug-title">调试信息</span>
        <span class="badge">${state.debug.lastObservedSource || '未观测'}</span>
      </summary>
      <div class="stack debug-content">
        <div class="row">
          <span class="footer">已观测 API</span>
          <strong>${state.debug.observedCaptureCount}</strong>
        </div>
        <div class="row">
          <span class="footer">已解析职位记录</span>
          <strong>${state.debug.parsedRecordCount}</strong>
        </div>
        <p class="footer">最近命中：${state.debug.lastObservedUrl ? simplifyObservedUrl(state.debug.lastObservedUrl) : '还没有捕获到目标接口。'}</p>
        ${recentObservedUrls}
        ${state.debug.lastError ? `<p class="footer">错误：${escapeHtml(state.debug.lastError)}</p>` : ''}
      </div>
    </details>
  `;
}
