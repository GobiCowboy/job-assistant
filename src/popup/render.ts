import type { AiSettings, CandidateProfile, Job, JobAnalysis, RuntimeStats, SkillInsight } from '../shared/models/job';
import type { RuntimeResponse } from '../shared/types/messages';
import {
  createEmptyProfile,
  escapeAttribute,
  escapeHtml,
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
      ${renderTabs()}
      ${renderActiveTab(state, jobs, jobsPayload.analyses, profile, aiSettings)}
    </div>
  `;
}

function renderTabs(): string {
  return `
    <nav class="tabs" aria-label="Popup tabs">
      ${renderTabButton('capture', '获取数据')}
      ${renderTabButton('analysis', 'AI 分析')}
      ${renderTabButton('settings', '设置')}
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
    return renderAnalysisTab(state, jobs, analyses);
  }

  if (uiState.activeTab === 'settings') {
    return renderSettingsTab(profile, aiSettings, state);
  }

  return renderCaptureTab(state, jobs, analyses);
}

function renderCaptureTab(
  state: RuntimeStatePayload,
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>
): string {
  return `
    <section class="panel stack">
      <div class="row row-top">
        <div>
          <h2 class="panel-title">获取数据</h2>
        </div>
        <button
          class="button button-primary button-compact"
          id="toggle-auto-enrich"
          type="button"
        >${state.autoHoverEnabled ? '停止补全' : '自动补全'}</button>
      </div>
      ${renderStats(state.stats.totalJobs, state.stats.detailJobs, state.stats.missingDetails)}
      <div class="button-row button-row-three">
        <button class="button button-secondary button-compact" id="export-json" type="button">导出 JSON</button>
        <button class="button button-secondary button-compact" id="export-csv" type="button">导出 CSV</button>
        <button class="button button-secondary button-compact" id="refresh-state" type="button">刷新</button>
      </div>
      <button class="button button-danger" id="clear-data" type="button">清空当前职位数据</button>
    </section>
    ${renderQuickList(jobs, analyses)}
    ${renderDebugSection(state)}
  `;
}

function renderQuickList(jobs: Job[], analyses: Record<string, JobAnalysis | undefined>): string {
  const previewJobs = jobs.slice(0, 6);

  if (previewJobs.length === 0) {
    return `
      <section class="panel stack">
        <div class="row">
          <h2 class="panel-title">最近职位</h2>
          <span class="badge">0 条</span>
        </div>
        <p class="footer">当前还没有职位入库。</p>
      </section>
    `;
  }

  return `
    <section class="panel stack">
      <div class="row">
        <h2 class="panel-title">最近职位</h2>
        <span class="badge">${jobs.length} 条</span>
      </div>
      <div class="compact-job-list">
        ${previewJobs
          .map((job) => {
            const analysis = analyses[job.id];
            return `
              <article class="compact-job-item">
                <div class="compact-job-head">
                  <strong>${escapeHtml(job.title || '未命名职位')}</strong>
                  <span>${escapeHtml(job.salary || '薪资未知')}</span>
                </div>
                <p class="compact-job-meta">${escapeHtml(job.company || '未知公司')}</p>
                ${
                  analysis
                    ? `<p class="compact-job-meta">${formatRecommendation(analysis.recommendation)} · ${analysis.scoreOverall.toFixed(1)} 分</p>`
                    : ''
                }
              </article>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderAnalysisTab(
  state: RuntimeStatePayload,
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>
): string {
  const selectedCount = uiState.selectedJobIds.length;
  const canAnalyze = state.analysis.profileConfigured && state.analysis.providerConfigured;

  return `
    <section class="panel stack">
      <div class="row">
        <div>
          <h2 class="panel-title">AI 分析</h2>
        </div>
        <span class="badge">${state.analysis.providerLabel}</span>
      </div>
      <div class="metrics metrics-two-row">
        <div class="metric">
          <span class="metric-label">已分析</span>
          <span class="metric-value">${state.analysis.analyzedJobs}</span>
        </div>
        <div class="metric">
          <span class="metric-label">推荐投递</span>
          <span class="metric-value">${state.analysis.applyCount}</span>
        </div>
        <div class="metric">
          <span class="metric-label">可考虑</span>
          <span class="metric-value">${state.analysis.considerCount}</span>
        </div>
        <div class="metric">
          <span class="metric-label">建议跳过</span>
          <span class="metric-value">${state.analysis.skipCount}</span>
        </div>
      </div>
      ${renderSkillInsight(state.analysis.latestSkillInsight)}
      <div class="button-row">
        <button class="button button-primary" id="analyze-pending" type="button" ${
          !canAnalyze || uiState.analyzingAll || uiState.analyzingSelected ? 'disabled' : ''
        }>${uiState.analyzingAll ? '分析中...' : '分析未分析职位'}</button>
        <button class="button button-secondary" id="analyze-selected" type="button" ${
          !canAnalyze || selectedCount === 0 || uiState.analyzingAll || uiState.analyzingSelected ? 'disabled' : ''
        }>${uiState.analyzingSelected ? '分析中...' : `分析已选 ${selectedCount}`}</button>
      </div>
      <div class="button-row button-row-three">
        <button class="button button-secondary button-compact" id="toggle-select-all" type="button">${
          jobs.length > 0 && selectedCount === jobs.length ? '取消全选' : '全选职位'
        }</button>
        <button class="button button-secondary button-compact" id="expand-all" type="button">${
          uiState.expandedJobIds.length === jobs.length && jobs.length > 0 ? '全部收起' : '全部展开'
        }</button>
        <button class="button button-secondary button-compact" id="refresh-analysis" type="button">刷新</button>
      </div>
      ${
        !state.analysis.profileConfigured || !state.analysis.providerConfigured
          ? `<p class="footer">先在设置页补齐求职画像和 API 配置，再开始分析。</p>`
          : ''
      }
      ${
        state.analysis.latestRun
          ? `<p class="footer">最近任务：${state.analysis.latestRun.completedJobs}/${state.analysis.latestRun.totalJobs}，失败 ${state.analysis.latestRun.failedJobs}</p>`
          : ''
      }
    </section>
    ${renderAnalysisJobs(jobs, analyses, canAnalyze)}
    ${uiState.error ? `<section class="panel stack"><p class="footer">${escapeHtml(uiState.error)}</p></section>` : ''}
  `;
}

function renderAnalysisJobs(
  jobs: Job[],
  analyses: Record<string, JobAnalysis | undefined>,
  canAnalyze: boolean
): string {
  if (jobs.length === 0) {
    return `
      <section class="panel stack">
        <div class="row">
          <h2 class="panel-title">职位预览</h2>
          <span class="badge">0 条</span>
        </div>
        <p class="footer">当前还没有职位。</p>
      </section>
    `;
  }

  return `
    <section class="panel stack">
      <div class="row">
        <h2 class="panel-title">职位预览</h2>
        <span class="badge">已选 ${uiState.selectedJobIds.length}</span>
      </div>
      <div class="job-list">
        ${jobs
          .map((job) => {
            const expanded = uiState.expandedJobIds.includes(job.id);
            const selected = uiState.selectedJobIds.includes(job.id);
            const analysis = analyses[job.id];

            return `
              <article class="job-item ${expanded ? 'job-item-expanded' : ''}">
                <div class="job-summary-row">
                  <label class="job-select">
                    <input class="job-select-input" data-job-id="${job.id}" type="checkbox" ${selected ? 'checked' : ''} />
                    <span class="job-select-title">${escapeHtml(job.title || '未命名职位')}</span>
                  </label>
                  <div class="job-summary-side">
                    <span class="job-summary-salary">${escapeHtml(job.salary || '薪资未知')}</span>
                    <button class="expand-button" data-job-id="${job.id}" type="button">${expanded ? '收起' : '展开'}</button>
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
                            !canAnalyze ||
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
    </section>
  `;
}

function renderSettingsTab(
  profile: CandidateProfile | null,
  aiSettings: AiSettings,
  state: RuntimeStatePayload
): string {
  const current = profile ?? createEmptyProfile();

  return `
    <section class="panel stack">
      <div class="row">
        <div>
          <h2 class="panel-title">个人资料</h2>
          <p class="panel-caption">可以自己填，也可以先把经历整段丢给 AI 帮你拆。</p>
        </div>
        <span class="badge">${state.analysis.profileConfigured ? '已完成' : '待完善'}</span>
      </div>
      <label class="field">
        <span class="field-label">自由描述</span>
        <textarea class="field-control field-area field-area-large" id="profile-assist-text" rows="5" placeholder="把你的经历、想找的岗位、城市偏好、薪资预期、优势和雷区一口气说给我。">${escapeHtml(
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
          <textarea class="field-control field-area field-area-large" name="resumeSummary" rows="5">${escapeHtml(
            current.resumeSummary
          )}</textarea>
        </label>
        <button class="button button-secondary" id="save-profile" type="submit" ${
          uiState.savingProfile ? 'disabled' : ''
        }>${uiState.savingProfile ? '保存中...' : '保存资料'}</button>
      </form>
    </section>
    <section class="panel stack">
      <div class="row">
        <div>
          <h2 class="panel-title">AI 接口</h2>
          <p class="panel-caption">支持兼容 OpenAI Chat Completions 的接口</p>
        </div>
        <span class="badge">${state.analysis.providerConfigured ? '可用' : '未配置'}</span>
      </div>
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
    ${uiState.error ? `<section class="panel stack"><p class="footer">${escapeHtml(uiState.error)}</p></section>` : ''}
  `;
}

function renderSkillInsight(skillInsight: SkillInsight | null): string {
  if (!skillInsight || skillInsight.jobCount === 0) {
    return '<p class="footer">还没有技能统计。</p>';
  }

  return `
    <div class="skill-summary">
      <p class="footer">高频技能：${skillInsight.topRequiredSkills.slice(0, 3).map((item) => item.skill).join('、') || '暂无'}</p>
      <p class="footer">优先补齐：${skillInsight.recommendedFocus.slice(0, 3).join('、') || '暂无'}</p>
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
  return `
    <div class="metrics">
      <div class="metric">
        <span class="metric-label">已保存职位</span>
        <span class="metric-value">${totalJobs}</span>
      </div>
      <div class="metric">
        <span class="metric-label">详情完整</span>
        <span class="metric-value">${detailJobs}</span>
      </div>
      <div class="metric">
        <span class="metric-label">待补详情</span>
        <span class="metric-value">${missingDetails}</span>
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
