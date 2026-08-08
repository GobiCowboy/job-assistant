import { DownloadSimple } from '@phosphor-icons/react';
import { useState } from 'react';
import type { Job } from '../../shared/models/job';
import { MetricItem, PageLayout, ToolbarMetrics, ToolbarPanel } from '../components/PageLayout';
import { clearAllData, setAutoHoverEnabled } from '../services/runtime';
import type { WorkbenchData } from '../types';
import { filterJobsBySearch } from '../utils/job-search';

interface Props {
  data: WorkbenchData;
  onUpdate: (patch: Partial<WorkbenchData>) => void;
  onCaptureToggle: () => void;
  searchQuery?: string;
  onCleared?: () => void;
  onNotify?: (text: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function CapturePage({ data, searchQuery = '', onUpdate, onCaptureToggle, onCleared, onNotify }: Props) {
  const { stats } = data.state;
  const completion = Math.round((stats.detailJobs / Math.max(1, stats.totalJobs)) * 100);
  const [clearing, setClearing] = useState(false);
  const visibleJobs = filterJobsBySearch(data.jobs, searchQuery);

  const toggleHover = async () => {
    if (!data.state.captureEnabled) {
      onNotify?.('请先开启采集，再使用自动补全', 'warning');
      return;
    }

    const enabled = !data.state.autoHoverEnabled;
    onUpdate({ state: { ...data.state, autoHoverEnabled: enabled } });
    await setAutoHoverEnabled(enabled);
  };

  const handleClearToggle = async () => {
    if (clearing) return;
    if (data.jobs.length === 0) {
      onNotify?.('当前没有可清空的职位数据', 'info');
      return;
    }
    const confirmed = window.confirm('清空后，职位、采集记录、AI 分析和简历产物都会删除。画像和 API 设置会保留。确定继续吗？');
    if (!confirmed) return;

    setClearing(true);
    try {
      await clearAllData();
      onUpdate({
        jobs: [],
        analyses: {},
        appliedJobIds: [],
        resumeDrafts: {},
        resumeDocuments: {},
        state: {
          ...data.state,
          stats: { totalJobs: 0, detailJobs: 0, missingDetails: 0 },
          analysis: {
            ...data.state.analysis,
            analyzedJobs: 0,
            applyCount: 0,
            considerCount: 0,
            skipCount: 0,
            latestRun: null,
            latestSkillInsight: null
          }
        }
      });
      onCleared?.();
      onNotify?.('职位数据已清空', 'success');
    } catch (cause) {
      onNotify?.(cause instanceof Error ? cause.message : '清空数据失败', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <PageLayout
      title="数据采集"
      className="capture-page"
      toolbarLayout="split"
      actions={(
        <>
          <button className="button" onClick={() => exportJobs(data.jobs, 'csv')}><DownloadSimple size={16} /> CSV</button>
          <button className="button" onClick={() => exportJobs(data.jobs, 'json')}><DownloadSimple size={16} /> JSON</button>
        </>
      )}
      toolbar={(
        <>
          <ToolbarPanel>
            <div className="focus-controls">
              <label className="switch-field">
                <strong className="capture-toggle-label">采集</strong>
                <button
                  className={`switch-control ${data.state.captureEnabled ? 'is-on' : ''}`}
                  onClick={onCaptureToggle}
                  aria-label={data.state.captureEnabled ? '关闭采集' : '开启采集'}
                  aria-pressed={data.state.captureEnabled}
                >
                  <span />
                </button>
              </label>
              <label className="switch-field">
                <strong className="capture-toggle-label">自动补全</strong>
                <button
                  className={`switch-control ${data.state.autoHoverEnabled ? 'is-on' : ''}`}
                  onClick={() => void toggleHover()}
                  aria-label={data.state.autoHoverEnabled ? '关闭自动补全' : '开启自动补全'}
                  aria-pressed={data.state.autoHoverEnabled}
                  disabled={!data.state.captureEnabled}
                  title={data.state.captureEnabled ? undefined : '请先开启采集'}
                >
                  <span />
                </button>
              </label>
              <label className="switch-field switch-field-danger">
                <strong className="capture-toggle-label">清空数据</strong>
                <button
                  className={`switch-control switch-control-danger ${clearing ? 'is-on is-busy' : ''}`}
                  onClick={() => void handleClearToggle()}
                  aria-label={clearing ? '正在清空数据' : '清空数据'}
                  aria-pressed={clearing}
                  disabled={clearing}
                >
                  <span />
                </button>
              </label>
            </div>
          </ToolbarPanel>
          <ToolbarMetrics>
            <MetricItem label="已采集" value={stats.totalJobs} hint="职位" />
            <MetricItem label="详情完整" value={stats.detailJobs} hint={`${completion}%`} />
            <MetricItem label="待补全" value={stats.missingDetails} hint="当前队列" emphasis={stats.missingDetails > 0} />
          </ToolbarMetrics>
        </>
      )}
    >
      <section className="surface data-panel page-table-panel">
        <JobTable jobs={visibleJobs} hasSearchQuery={Boolean(searchQuery.trim())} />
        <details className="debug-disclosure">
          <summary>采集详情</summary>
          <span>{data.state.debug.observedCaptureCount} 次观察 · {data.state.debug.lastObservedSource || '暂无来源'}</span>
          <code>{data.state.debug.lastObservedUrl || '暂无最近请求'}</code>
        </details>
      </section>
    </PageLayout>
  );
}

function JobTable({ jobs, hasSearchQuery }: { jobs: Job[]; hasSearchQuery: boolean }) {
  if (!jobs.length) {
    return <div className="empty-state">{hasSearchQuery ? '没有匹配的职位' : '暂无采集职位'}</div>;
  }

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>职位</th>
            <th>公司</th>
            <th>地点</th>
            <th>薪资</th>
            <th>详情</th>
            <th>URL</th>
            <th>更新时间</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id}>
              <td><strong>{job.title}</strong></td>
              <td>{job.company}</td>
              <td>{job.district ? `${job.city} · ${job.district}` : job.city}</td>
              <td>{job.salary}</td>
              <td>
                <span className={`status-pill ${job.detailCaptured ? 'status-success' : 'status-muted'}`}>
                  {job.detailCaptured ? '已补全' : '待补全'}
                </span>
              </td>
              <td>
                {job.url && job.url !== '#'
                  ? <a className="table-link" href={job.url} target="_blank" rel="noreferrer">打开链接</a>
                  : <span className="muted">暂无</span>}
              </td>
              <td>{job.lastUpdatedAt.slice(11, 16)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function exportJobs(jobs: Job[], format: 'csv' | 'json') {
  const content = format === 'json'
    ? JSON.stringify(jobs, null, 2)
    : [['职位', '公司', '城市', '薪资', '平台'], ...jobs.map((job) => [job.title, job.company, job.city, job.salary, job.platform])]
      .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n');
  const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `jobs.${format}`;
  anchor.click();
  URL.revokeObjectURL(url);
}
