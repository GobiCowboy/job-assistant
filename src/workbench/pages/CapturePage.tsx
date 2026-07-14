import { ArrowSquareOut, DownloadSimple, Pause, Play } from '@phosphor-icons/react';
import type { Job } from '../../shared/models/job';
import { setAutoHoverEnabled } from '../services/runtime';
import type { WorkbenchData } from '../types';

interface Props {
  data: WorkbenchData;
  onUpdate: (patch: Partial<WorkbenchData>) => void;
}

export function CapturePage({ data, onUpdate }: Props) {
  const { stats } = data.state;
  const completion = Math.round((stats.detailJobs / Math.max(1, stats.totalJobs)) * 100);

  const toggleHover = async () => {
    const enabled = !data.state.autoHoverEnabled;
    onUpdate({ state: { ...data.state, autoHoverEnabled: enabled } });
    await setAutoHoverEnabled(enabled);
  };

  return (
    <div className="workbench-page capture-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Observer 模式 · 当前页面</p>
          <h1>数据采集</h1>
          <p>浏览招聘网站时自动记录职位，详情补全仍由你主动控制。</p>
        </div>
        <div className="page-actions">
          <button className="button" onClick={() => exportJobs(data.jobs, 'csv')}><DownloadSimple size={16} /> CSV</button>
          <button className="button" onClick={() => exportJobs(data.jobs, 'json')}><DownloadSimple size={16} /> JSON</button>
        </div>
      </header>

      <div className="capture-summary">
        <section className="focus-panel capture-focus">
          <div>
            <span className="focus-kicker">当前最需要处理</span>
            <h2>{stats.missingDetails > 0 ? `${stats.missingDetails} 条职位等待补全` : '当前职位详情均已完整'}</h2>
            <p>{stats.missingDetails > 0 ? '开启自动补全后，只处理当前页面中可见的职位。' : `已完成 ${stats.detailJobs} 条职位详情采集。`}</p>
          </div>
          <button className="button button-primary focus-action" onClick={() => void toggleHover()}>
            {data.state.autoHoverEnabled ? <Pause size={17} /> : <Play size={17} />}
            {data.state.autoHoverEnabled ? '暂停自动补全' : '开始自动补全'}
          </button>
        </section>

        <div className="metric-strip">
          <Metric label="已采集" value={stats.totalJobs} hint="职位" />
          <Metric label="详情完整" value={stats.detailJobs} hint={`${completion}%`} />
          <Metric label="待补全" value={stats.missingDetails} hint="当前队列" emphasis={stats.missingDetails > 0} />
        </div>
      </div>

      <section className="surface data-panel capture-table-panel">
        <div className="surface-title">
          <div><h2>最近采集</h2><p className="muted small">按更新时间排列，共 {data.jobs.length} 条</p></div>
          <div className="panel-actions">
            <span className={`status-pill ${data.state.captureEnabled ? 'status-success' : 'status-muted'}`}>
              <span className="status-dot" />{data.state.captureEnabled ? '监听中' : '已暂停'}
            </span>
            <button className="button button-quiet" onClick={() => window.open(data.jobs[0]?.url || '#', '_blank')}>
              <ArrowSquareOut size={15} />打开最近职位
            </button>
          </div>
        </div>
        <JobTable jobs={data.jobs} />
        <details className="debug-disclosure">
          <summary>采集详情</summary>
          <span>{data.state.debug.observedCaptureCount} 次观察 · {data.state.debug.lastObservedSource || '暂无来源'}</span>
          <code>{data.state.debug.lastObservedUrl || '暂无最近请求'}</code>
        </details>
      </section>
    </div>
  );
}

function Metric({ label, value, hint, emphasis = false }: { label: string; value: number; hint: string; emphasis?: boolean }) {
  return <div className={`metric-item ${emphasis ? 'is-emphasis' : ''}`}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>;
}

function JobTable({ jobs }: { jobs: Job[] }) {
  return <div className="table-scroll"><table><thead><tr><th>职位</th><th>公司</th><th>地点</th><th>薪资</th><th>详情</th><th>更新时间</th></tr></thead><tbody>{jobs.map((job) => <tr key={job.id}><td><strong>{job.title}</strong><small>{job.platform}</small></td><td>{job.company}</td><td>{job.city}</td><td>{job.salary}</td><td><span className={`status-pill ${job.detailCaptured ? 'status-success' : 'status-muted'}`}>{job.detailCaptured ? '已补全' : '待补全'}</span></td><td>{job.lastUpdatedAt.slice(11, 16)}</td></tr>)}</tbody></table></div>;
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
