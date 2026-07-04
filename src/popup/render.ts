import type { AiSettings, CandidateProfile, Job, JobAnalysis, RuntimeStats, SkillInsight } from '../shared/models/job';
import type { RuntimeResponse } from '../shared/types/messages';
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
      ${renderAppHeader()}
      ${renderTabs()}
      <div class="tab-stage">
        ${renderActiveTab(state, jobs, jobsPayload.analyses, profile, aiSettings)}
      </div>
    </div>
  `;
}

function renderAppHeader(): string {
  const refreshClass = uiState.activeTab === 'analysis' ? 'refresh-analysis-button' : 'refresh-state-button';

  return `
    <header class="app-header">
      <h1 class="app-brand">职位采集器</h1>
      <div class="app-tools" aria-label="全局工具">
        <button class="tool-button ${refreshClass}" type="button" aria-label="刷新" title="刷新">↻</button>
        <button class="tool-button profile-settings-button" type="button" aria-label="个人画像" title="个人画像">
          <svg class="tool-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 12.4a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4Z" />
            <path d="M4.8 20.2c.8-3.8 3.4-5.8 7.2-5.8s6.4 2 7.2 5.8" />
          </svg>
        </button>
        <button class="tool-button api-settings-button" type="button" aria-label="API 设置" title="API 设置">⚙</button>
      </div>
    </header>
  `;
}

function renderTabs(): string {
  return `
    <nav class="tabs" aria-label="Popup tabs">
      ${renderTabButton('capture', '数据')}
      ${renderTabButton('analysis', 'AI 分析')}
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
          <button class="action-tile export-json-button" type="button"><span class="tile-icon">{}</span><span>JSON</span></button>
          <button class="action-tile export-csv-button" type="button"><span class="tile-icon">▤</span><span>CSV</span></button>
          <button class="action-tile refresh-state-button" type="button"><span class="tile-icon">↻</span><span>同步</span></button>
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
        secondaryMeta: `最近任务 ${formatRunStatus(state)}`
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
              <article class="job-item ${expanded ? 'job-item-expanded' : ''}">
                <div class="job-summary-row">
                  <label class="job-select job-select-block">
                    <input class="job-select-input" data-job-id="${job.id}" type="checkbox" ${selected ? 'checked' : ''} />
                    <span class="job-select-copy">
                      <span class="job-select-title">${escapeHtml(job.title || '未命名职位')}</span>
                    </span>
                  </label>
                  <div class="job-summary-side">
                    <span class="job-summary-salary">${escapeHtml(job.salary || '薪资未知')}</span>
                    <button class="icon-button expand-button" data-job-id="${job.id}" type="button" aria-label="${expanded ? '收起' : '展开'}">${expanded ? '▾' : '▸'}</button>
                  </div>
                </div>
                ${
                  expanded
                    ? `
                      <div class="job-expanded-body">
                        <p class="job-company">${escapeHtml(job.company || '未知公司')}</p>
                        <p class="job-meta">${[job.city, job.district, job.experience, job.education]
                          .filter(Boolean)
                          .map(escapeHtml)
                          .join(' · ') || '字段待补充'}</p>
                        ${renderAnalysisSnippet(analysis)}
                        <div class="button-row">
                          <button class="button button-secondary analyze-job-button" data-job-id="${job.id}" type="button" ${
                            uiState.analyzingAll ||
                            uiState.analyzingSelected ||
                            uiState.analyzingJobId === job.id
                              ? 'disabled'
                              : ''
                          }>${uiState.analyzingJobId === job.id ? '分析中...' : analysis ? '重新分析' : '分析职位'}</button>
                          ${
                            job.url
                              ? `<a class="button button-link" href="${job.url}" target="_blank" rel="noreferrer">打开职位</a>`
                              : '<span></span>'
                          }
                        </div>
                      </div>
                    `
                    : ''
                }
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
          meta: state.analysis.providerConfigured ? '接口可用' : '接口未配置'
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

  return `
    <section class="page-workspace stack settings-panel">
      ${renderPageHero({
        title: '个人画像',
        meta: profileStatus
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
          <div class="field-grid">
            <label class="field">
              <span class="field-label">称呼</span>
              <input class="field-control" name="name" type="text" value="${escapeAttribute(current.name || '')}" />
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

function formatRunStatus(state: RuntimeStatePayload): string {
  const latestRun = state.analysis.latestRun;

  if (!latestRun) {
    return '暂无';
  }

  if (latestRun.status === 'failed') {
    return '失败';
  }

  if (latestRun.status === 'running') {
    return '进行中';
  }

  if (latestRun.status === 'completed') {
    return latestRun.failedJobs > 0 ? `完成，失败 ${latestRun.failedJobs}` : '完成';
  }

  return latestRun.status;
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
