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
        <span class="metric-label">唯一职位</span>
        <span class="metric-value">${totalJobs}</span>
      </div>
      <div class="metric">
        <span class="metric-label">详情已抓</span>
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
                  <span class="mini-badge">${job.detailCaptured ? '详情已抓' : '仅列表'}</span>
                </div>
                <p class="job-meta">${[job.city, job.district, job.salary].filter(Boolean).join(' · ') || '字段待补充'}</p>
                <p class="job-meta">${[job.experience, job.education].filter(Boolean).join(' · ') || '经验/学历待补充'}</p>
                <p class="job-id"><code>${job.platformJobId}</code></p>
              </article>
            `
          )
          .join('')}
      </div>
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
    <section class="panel">
      <div class="row">
        <h2 class="panel-title">调试状态</h2>
        <span class="badge">${state.debug.lastObservedSource || '未观测'}</span>
      </div>
      <div class="stack">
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
    </section>
  `;
}

function renderApp(state: RuntimeResponse): string {
  if (state.ok && 'stats' in state) {
    const { totalJobs, detailJobs, missingDetails } = state.stats;

    return `
      <div class="shell">
        <section class="hero">
          <p class="eyebrow">Job Collector</p>
          <h1 class="title">0.1</h1>
          <p class="subtitle">扩展骨架已经就位。下一步我们会把采集、解析、合并和存储逐块接上。</p>
        </section>

        <section class="panel">
          <div class="row">
            <h2 class="panel-title">当前状态</h2>
            <span class="badge">${state.autoHoverEnabled ? '自动 Hover 已开' : '自动 Hover 未开'}</span>
          </div>
          ${renderStats(totalJobs, detailJobs, missingDetails)}
          <p class="footer">按 <code>platformJobId</code> 去重统计；同一职位重复打开不会重复计数。</p>
        </section>

        ${renderDebugSection(state)}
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
      ${renderJobs(jobs)}
      <section class="panel stack">
        <div class="row">
          <h2 class="panel-title">导出</h2>
          <span class="badge">本地文件</span>
        </div>
        <div class="button-row">
          <button class="button button-primary" id="export-json" type="button">导出 JSON</button>
          <button class="button button-secondary" id="export-csv" type="button">导出 CSV</button>
        </div>
        <button class="button button-secondary" id="refresh-state" type="button">刷新状态</button>
        <p class="footer">当前数据保存在扩展自己的 IndexedDB 中，导出时会生成本地下载文件。</p>
      </section>
    `;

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
