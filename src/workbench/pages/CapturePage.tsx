import { ArrowSquareOut, DownloadSimple, Pause, Play, Sparkle } from '@phosphor-icons/react';
import type { Job } from '../../shared/models/job';
import type { WorkbenchData } from '../types';
import { setAutoHoverEnabled } from '../services/runtime';

interface Props { data: WorkbenchData; onUpdate: (patch: Partial<WorkbenchData>) => void; }

export function CapturePage({ data, onUpdate }: Props) {
  const { stats } = data.state;
  const toggleHover = async () => {
    const enabled = !data.state.autoHoverEnabled;
    onUpdate({ state: { ...data.state, autoHoverEnabled: enabled } });
    await setAutoHoverEnabled(enabled);
  };
  const exportJson = () => download('jobs.json', JSON.stringify(data.jobs, null, 2), 'application/json');
  const exportCsv = () => {
    const rows = [['职位', '公司', '城市', '薪资', '平台'], ...data.jobs.map((job) => [job.title, job.company, job.city, job.salary, job.platform])];
    download('jobs.csv', rows.map((row) => row.map(csvCell).join(',')).join('\n'), 'text/csv;charset=utf-8');
  };
  return <>
    <header className="page-header"><div><p className="eyebrow">Observer 模式 · 只采集当前页面可见职位</p><h1>数据采集</h1><p>在招聘网站浏览时，工作站会保留职位摘要，并等待你主动补全详情。</p></div><div className="page-actions"><button className="button" onClick={exportCsv}><DownloadSimple size={16} /> 导出 CSV</button><button className="button" onClick={exportJson}><DownloadSimple size={16} /> 导出 JSON</button></div></header>
    <div className="metric-grid"><Metric label="已采集职位" value={stats.totalJobs} hint="本地保存" /><Metric label="详情完整" value={stats.detailJobs} hint={`${Math.round((stats.detailJobs / Math.max(1, stats.totalJobs)) * 100)}% 完整率`} /><Metric label="待补全" value={stats.missingDetails} hint="可手动 Hover" /><Metric label="最近观察" value={data.state.debug.observedCaptureCount} hint={data.state.debug.lastObservedSource || '暂无'} /></div>
    <div className="capture-grid"><section className="surface"><div className="surface-title"><h2>采集进度</h2><span className="status-pill status-success"><span className="status-dot" /> {data.state.captureEnabled ? '监听中' : '已暂停'}</span></div><div className="capture-progress"><div className="progress-ring"><strong>{stats.totalJobs}</strong><span>职位</span></div><div><h3>{data.state.captureEnabled ? '正在观察当前页面' : '采集已暂停'}</h3><p className="muted">{data.state.debug.lastObservedUrl || '打开招聘网站后开始记录请求'}</p><div className="progress-bar"><span style={{ width: `${Math.min(100, (stats.detailJobs / Math.max(1, stats.totalJobs)) * 100)}%` }} /></div><p className="small muted">详情补全率 {Math.round((stats.detailJobs / Math.max(1, stats.totalJobs)) * 100)}%</p></div></div></section><section className="surface"><div className="surface-title"><h2>快速操作</h2><Sparkle size={18} color="var(--primary)" /></div><div className="quick-actions"><button className="action-row" onClick={() => void toggleHover()}><span className="action-icon">{data.state.autoHoverEnabled ? <Pause size={17} /> : <Play size={17} />}</span><span><strong>{data.state.autoHoverEnabled ? '暂停自动补全' : '开启自动补全'}</strong><small>仅作用于当前页面可见职位</small></span></button><button className="action-row" onClick={() => window.open(data.jobs[0]?.url || '#', '_blank')}><span className="action-icon"><ArrowSquareOut size={17} /></span><span><strong>打开最近职位</strong><small>{data.jobs[0]?.title || '暂无职位'}</small></span></button></div></section></div>
    <section className="surface table-surface"><div className="surface-title"><h2>最近采集</h2><span className="muted small">共 {data.jobs.length} 条</span></div><JobTable jobs={data.jobs} /></section>
  </>;
}

function Metric({ label, value, hint }: { label: string; value: number; hint: string }) { return <div className="metric-card"><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>; }
function JobTable({ jobs }: { jobs: Job[] }) { return <div className="table-wrap"><table><thead><tr><th>职位</th><th>公司</th><th>地点</th><th>薪资</th><th>详情</th><th>更新时间</th></tr></thead><tbody>{jobs.map((job) => <tr key={job.id}><td><strong>{job.title}</strong><small>{job.platform}</small></td><td>{job.company}</td><td>{job.city}</td><td>{job.salary}</td><td><span className={`status-pill ${job.detailCaptured ? 'status-success' : 'status-muted'}`}>{job.detailCaptured ? '已补全' : '待补全'}</span></td><td>{job.lastUpdatedAt.slice(11, 16)}</td></tr>)}</tbody></table></div>; }
function csvCell(value: string) { return `"${value.replaceAll('"', '""')}"`; }
function download(name: string, content: string, type: string) { const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url); }
