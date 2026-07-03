import './styles.css';
import { createLogger } from '../logging';
import { exportJobsAsCsv, exportJobsAsJson } from '../export';
import type { Job } from '../shared/models/job';
import { MESSAGE_TYPE, type RuntimeResponse } from '../shared/types/messages';
import { getSafeErrorMessage } from '../shared/utils/runtime';

const logger = createLogger();
const JOB_PREVIEW_LIMIT = 12;

function simplifyObservedUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const number = parsed.searchParams.get('number');

    if (number) {
      return `${parsed.pathname} · ${number}`;
    }

    return parsed.pathname;
  } catch {
    return url;
  }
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

function renderJobs(jobs: Job[]): string {
  if (jobs.length === 0) {
    return `
      <section class="panel stack">
        <div class="row">
          <h2 class="panel-title">职位预览</h2>
          <span class="badge">0 条</span>
        </div>
        <p class="footer">当前还没有职位入库。先在智联列表页正常浏览，或触发详情采集。</p>
      </section>
    `;
  }

  const previewJobs = jobs.slice(0, JOB_PREVIEW_LIMIT);

  return `
    <section class="panel stack">
      <div class="row">
        <h2 class="panel-title">职位预览</h2>
        <span class="badge">最近 ${previewJobs.length} / 共 ${jobs.length}</span>
      </div>
      <div class="job-list">
        ${previewJobs
          .map(
            (job) => `
              <article class="job-item">
                <div class="row row-start">
                  <div class="job-main">
                    <h3 class="job-title">${job.title || '未命名职位'}</h3>
                    <p class="job-company">${job.company || '未知公司'}</p>
                  </div>
                  <span class="mini-badge">${job.detailCaptured ? '详情完整' : '待补详情'}</span>
                </div>
                <p class="job-meta">${[job.city, job.district, job.salary].filter(Boolean).join(' · ') || '字段待补充'}</p>
                <p class="job-meta">${[job.experience, job.education].filter(Boolean).join(' · ') || '经验/学历待补充'}</p>
                ${
                  job.url
                    ? `<a class="job-link" href="${job.url}" target="_blank" rel="noreferrer">打开职位</a>`
                    : ''
                }
              </article>
            `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderAutoDetailSection(autoHoverEnabled: boolean): string {
  return `
    <section class="panel stack">
      <div class="row">
        <h2 class="panel-title">详情补全</h2>
        <span class="badge">${autoHoverEnabled ? '运行中' : '未开启'}</span>
      </div>
      <p class="footer">开启后会记住当前状态。刷新、翻页或列表变化后，会自动继续补全；滚到当前页底部时暂停等待。</p>
      <button class="button ${autoHoverEnabled ? 'button-secondary' : 'button-primary'}" id="toggle-auto-enrich" type="button">
        ${autoHoverEnabled ? '停止自动补全' : '自动补全当前页面'}
      </button>
    </section>
  `;
}

function renderDebugSection(state: Extract<RuntimeResponse, { ok: true; stats: unknown }>): string {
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
        ${state.debug.lastError ? `<p class="footer">错误：${state.debug.lastError}</p>` : ''}
      </div>
    </details>
  `;
}

function renderApp(state: RuntimeResponse): string {
  if (state.ok && 'stats' in state) {
    const { totalJobs, detailJobs, missingDetails } = state.stats;

    return `
      <div class="shell">
        <section class="panel header-panel">
          <div class="row row-start">
            <div class="header-copy">
              <p class="eyebrow">职位采集器</p>
              <h1 class="title">本地职位库</h1>
              <p class="subtitle">浏览职位时，已抓到的数据会自动保存在这里。</p>
            </div>
            <span class="status-pill">${state.autoHoverEnabled ? '自动补全详情：已开启' : '自动补全详情：未开启'}</span>
          </div>
        </section>

        <section class="panel">
          <h2 class="panel-title">采集状态</h2>
          ${renderStats(totalJobs, detailJobs, missingDetails)}
          <p class="footer">重复职位会自动合并，不会重复保存。</p>
        </section>
      </div>
    `;
  }

  return `
    <div class="shell">
      <section class="panel">
        <h1 class="title">Job Collector</h1>
        <p class="subtitle">无法读取运行状态。</p>
      </section>
    </div>
  `;
}

async function sendRuntimeMessage(message: { type: string }): Promise<RuntimeResponse> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      message,
      (response: RuntimeResponse | undefined) => {
        const runtimeError = chrome.runtime.lastError;

        if (runtimeError) {
          reject(new Error(runtimeError.message));
          return;
        }

        if (!response) {
          reject(new Error('Background returned empty response.'));
          return;
        }

        resolve(response);
      }
    );
  });
}

async function fetchRuntimeState(): Promise<Extract<RuntimeResponse, { ok: true; stats: unknown }>> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GET_RUNTIME_STATE
  });

  if (!('stats' in response)) {
    throw new Error('Background returned unexpected runtime state payload.');
  }

  return response;
}

async function fetchJobs(): Promise<Job[]> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.GET_JOBS
  });

  if (!('jobs' in response)) {
    throw new Error('Background returned unexpected jobs payload.');
  }

  return response.jobs;
}

async function setAutoHoverEnabled(enabled: boolean): Promise<void> {
  await chrome.storage.local.set({
    autoHoverEnabled: enabled
  });
}

async function clearAllData(): Promise<void> {
  const response = await sendRuntimeMessage({
    type: MESSAGE_TYPE.CLEAR_ALL_DATA
  });

  if (!('cleared' in response) || response.cleared !== true) {
    throw new Error('Background did not confirm data clearing.');
  }
}

function downloadTextFile(filename: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

function buildExportFilename(extension: 'json' | 'csv'): string {
  const timestamp = new Date().toISOString().replaceAll(':', '-');
  return `job-collector-${timestamp}.${extension}`;
}

async function mount(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');

  if (!app) {
    return;
  }

  try {
    const [state, jobs] = await Promise.all([fetchRuntimeState(), fetchJobs()]);
    app.innerHTML = `
      ${renderApp(state)}
      ${renderAutoDetailSection(state.autoHoverEnabled)}
      ${renderJobs(jobs)}
      <section class="panel stack">
        <div class="row">
          <h2 class="panel-title">数据操作</h2>
          <span class="badge">本地文件</span>
        </div>
        <div class="button-row">
          <button class="button button-primary" id="export-json" type="button">导出 JSON</button>
          <button class="button button-secondary" id="export-csv" type="button">导出 CSV</button>
        </div>
        <div class="button-row button-row-single">
          <button class="button button-danger" id="clear-data" type="button">清空本地数据</button>
          <button class="button button-secondary" id="refresh-state" type="button">刷新数据</button>
        </div>
        <p class="footer">导出会生成本地文件。清空后，当前职位、解析记录和采集缓存都会一起删除。</p>
      </section>
      ${renderDebugSection(state)}
    `;

    app.querySelector<HTMLButtonElement>('#toggle-auto-enrich')?.addEventListener('click', () => {
      void setAutoHoverEnabled(!state.autoHoverEnabled).then(() => {
        void mount();
      });
    });

    app.querySelector<HTMLButtonElement>('#export-json')?.addEventListener('click', () => {
      downloadTextFile(
        buildExportFilename('json'),
        exportJobsAsJson(jobs),
        'application/json;charset=utf-8'
      );
    });

    app.querySelector<HTMLButtonElement>('#export-csv')?.addEventListener('click', () => {
      downloadTextFile(
        buildExportFilename('csv'),
        exportJobsAsCsv(jobs),
        'text/csv;charset=utf-8'
      );
    });

    app.querySelector<HTMLButtonElement>('#clear-data')?.addEventListener('click', () => {
      const confirmed = window.confirm('清空后，当前已保存的职位和采集记录都会删除。确定继续吗？');

      if (!confirmed) {
        return;
      }

      void clearAllData().then(() => {
        void mount();
      });
    });

    app.querySelector<HTMLButtonElement>('#refresh-state')?.addEventListener('click', () => {
      void mount();
    });
  } catch (error) {
    logger.error({
      module: 'popup',
      action: 'mount_failed',
      message: 'Failed to mount popup.',
      meta: {
        error: getSafeErrorMessage(error)
      }
    });

    app.innerHTML = `
      <div class="shell">
        <section class="panel">
          <h1 class="title">Job Collector</h1>
          <p class="subtitle">启动失败：${getSafeErrorMessage(error)}</p>
        </section>
      </div>
    `;
  }
}

void mount();
