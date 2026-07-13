import { CheckCircle, Circle, Funnel, Lightning, WarningCircle } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { JobAnalysis } from '../../shared/models/job';
import type { WorkbenchData } from '../types';

interface Props { data: WorkbenchData; onUpdate: (patch: Partial<WorkbenchData>) => void; }
type Filter = 'all' | 'apply' | 'consider' | 'skip';

export function AnalysisPage({ data, onUpdate }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState(data.jobs[0]?.id ?? '');
  const items = useMemo(() => data.jobs.filter((job) => filter === 'all' || data.analyses[job.id]?.recommendation === filter), [data.jobs, data.analyses, filter]);
  const selected = data.jobs.find((job) => job.id === selectedId) ?? items[0];
  const selectedAnalysis = selected ? data.analyses[selected.id] : undefined;
  const runDemoAnalysis = () => {
    if (!selected) return;
    const analysis: JobAnalysis = selectedAnalysis ?? { id: `${selected.id}-analysis`, jobId: selected.id, profileId: data.profile.id, scoreOverall: 0.78, recommendation: 'consider', roleType: selected.title, matchedSkills: selected.skills, missingSkills: [], hardStops: [], softGaps: [], strengths: ['技能关键词匹配'], risks: [], salaryFit: 'good', locationFit: 'match', summary: '已完成本地演示分析，可连接 API 设置中的模型进行真实分析。', nextAction: '围绕岗位关键词准备简历版本。', confidence: 'medium', provider: 'demo', model: 'demo', promptVersion: 'workbench-demo', analyzedAt: new Date().toISOString() };
    onUpdate({ analyses: { ...data.analyses, [selected.id]: analysis }, state: { ...data.state, analysis: { ...data.state.analysis, analyzedJobs: Object.values({ ...data.analyses, [selected.id]: analysis }).filter(Boolean).length } } });
  };
  return <>
    <header className="page-header"><div><p className="eyebrow">画像匹配 · 仅对已采集职位分析</p><h1>职位分析</h1><p>先看匹配度，再决定哪些职位值得投入定制简历。</p></div><div className="page-actions"><button className="button"><Funnel size={16} /> 筛选</button><button className="button button-primary" onClick={runDemoAnalysis}><Lightning size={16} /> 分析当前职位</button></div></header>
    <div className="analysis-tabs">{(['all', 'apply', 'consider', 'skip'] as Filter[]).map((value) => <button key={value} className={filter === value ? 'is-active' : ''} onClick={() => setFilter(value)}>{value === 'all' ? '全部' : value === 'apply' ? '建议投递' : value === 'consider' ? '可以考虑' : '暂不匹配'} <span>{value === 'all' ? data.jobs.length : items.filter((job) => data.analyses[job.id]?.recommendation === value).length}</span></button>)}</div>
    <div className="analysis-layout"><section className="surface table-surface"><div className="surface-title"><h2>岗位列表</h2><span className="muted small">按匹配分排序</span></div><div className="table-wrap"><table><thead><tr><th>职位</th><th>公司</th><th>匹配度</th><th>建议</th></tr></thead><tbody>{items.map((job) => { const analysis = data.analyses[job.id]; return <tr key={job.id} className={selected?.id === job.id ? 'is-selected' : ''} onClick={() => setSelectedId(job.id)}><td><strong>{job.title}</strong><small>{job.city} · {job.experience}</small></td><td>{job.company}</td><td><Score score={analysis?.scoreOverall} /></td><td><Recommendation recommendation={analysis?.recommendation} /></td></tr>; })}</tbody></table></div></section><Inspector job={selected} analysis={selectedAnalysis} /></div>
  </>;
}

function Inspector({ job, analysis }: { job?: WorkbenchData['jobs'][number]; analysis?: JobAnalysis }) { if (!job) return <aside className="surface empty-state">选择一个职位查看分析</aside>; return <aside className="surface inspector"><div className="surface-title"><div><h2>{job.title}</h2><p className="muted">{job.company} · {job.city}</p></div>{analysis && <Score score={analysis.scoreOverall} />}</div>{analysis ? <><div className="inspector-summary"><Recommendation recommendation={analysis.recommendation} /><p>{analysis.summary}</p></div><InfoGroup title="匹配优势" icon={<CheckCircle color="var(--success)" />} items={analysis.strengths} /><InfoGroup title="待补充" icon={<WarningCircle color="var(--warning)" />} items={[...analysis.missingSkills, ...analysis.softGaps]} /></> : <div className="empty-state">尚未分析<br /><span className="small">点击右上角开始一次本地演示分析</span></div>}</aside>; }
function InfoGroup({ title, icon, items }: { title: string; icon: ReactNode; items: string[] }) { return <div className="info-group"><h3>{icon}{title}</h3>{items.length ? <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted small">暂无</p>}</div>; }
function Score({ score }: { score?: number }) { return <span className="score">{score == null ? '—' : `${Math.round(score * 100)}%`}</span>; }
function Recommendation({ recommendation }: { recommendation?: JobAnalysis['recommendation'] }) { const label = recommendation === 'apply' ? '建议投递' : recommendation === 'consider' ? '可以考虑' : recommendation === 'skip' ? '暂不匹配' : '待分析'; return <span className={`status-pill status-${recommendation ?? 'muted'}`}>{recommendation ? <CheckCircle size={13} /> : <Circle size={13} />}{label}</span>; }
