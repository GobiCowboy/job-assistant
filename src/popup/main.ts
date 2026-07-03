import './styles.css';
import { createLogger } from '../logging';
import { MESSAGE_TYPE, type RuntimeResponse } from '../shared/types/messages';
import { getSafeErrorMessage } from '../shared/utils/runtime';

const logger = createLogger();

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

        <section class="panel stack">
          <button class="button button-primary" id="refresh-state" type="button">刷新状态</button>
          <p class="footer">当前版本已接入采集观察、基础解析、合并和本地存储链路。</p>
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

async function fetchRuntimeState(): Promise<RuntimeResponse> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type: MESSAGE_TYPE.GET_RUNTIME_STATE
      },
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

async function mount(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');

  if (!app) {
    return;
  }

  try {
    const state = await fetchRuntimeState();
    app.innerHTML = renderApp(state);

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
