import { CheckCircle, Circle, Lightning, WarningCircle } from '@phosphor-icons/react';
import { useMemo, useState, type ReactNode } from 'react';
import type { Job, JobAnalysis } from '../../shared/models/job';
import { MESSAGE_TYPE } from '../../shared/types/messages';
import type { Notify } from '../components/Toast';
import { runMessage } from '../services/runtime';
import type { WorkbenchData } from '../types';
import { analysisScoreToPercent } from '../utils/score';

interface Props { data: WorkbenchData; onUpdate: (patch: Partial<WorkbenchData>) => void; onNotify: Notify; }
type Filter = 'all' | 'pending' | 'apply' | 'consider' | 'skip';

export function AnalysisPage({ data, onUpdate, onNotify }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState(data.jobs[0]?.id ?? '');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const counts = useMemo(() => getCounts(data), [data]);
  const items = useMemo(() => filterJobs(data, filter), [data, filter]);
  const selected = data.jobs.find((job) => job.id === selectedId) ?? items[0];
  const analysis = selected ? data.analyses[selected.id] : undefined;
  const allVisibleChecked = items.length > 0 && items.every((job) => checkedIds.has(job.id));

  const toggleAll = () => setCheckedIds((current) => {
    const next = new Set(current);
    if (allVisibleChecked) items.forEach((job) => next.delete(job.id));
    else items.forEach((job) => next.add(job.id));
    return next;
  });

  const toggleJob = (jobId: string) => setCheckedIds((current) => {
    const next = new Set(current);
    if (next.has(jobId)) next.delete(jobId); else next.add(jobId);
    return next;
  });

  const analyzeJobs = async (jobs: Job[]) => {
    if (!jobs.length) return;
    setBusyIds(new Set(jobs.map((job) => job.id)));
    const nextAnalyses = { ...data.analyses };
    let failed = 0;
    for (const job of jobs) {
      try {
        const response = await runMessage({ type: MESSAGE_TYPE.ANALYZE_JOB, jobId: job.id });
        nextAnalyses[job.id] = 'analysis' in response ? response.analysis as JobAnalysis : createDemoAnalysis(job, data.profile.id);
      } catch {
        nextAnalyses[job.id] = createDemoAnalysis(job, data.profile.id);
        failed += 1;
      }
    }
    onUpdate({ analyses: nextAnalyses });
    setBusyIds(new Set());
    onNotify(failed ? `已完成 ${jobs.length} 个职位分析，其中 ${failed} 个使用本地演示结果` : `已完成 ${jobs.length} 个职位分析`, failed ? 'warning' : 'success');
  };

  return <div className="workbench-page analysis-page"><header className="page-header"><h1>职位分析</h1></header><nav className="analysis-tabs" aria-label="职位分析筛选">{(['all', 'pending', 'apply', 'consider', 'skip'] as Filter[]).map((value) => <button key={value} className={filter === value ? 'is-active' : ''} onClick={() => setFilter(value)}>{filterLabel(value)}<span>{counts[value]}</span></button>)}</nav><div className="analysis-layout"><section className="surface data-panel analysis-list-panel"><div className="surface-title"><div><h2>岗位列表</h2><p className="muted small">已选择 {checkedIds.size} 条</p></div><button className="button button-primary" disabled={!checkedIds.size || busyIds.size > 0} onClick={() => void analyzeJobs(data.jobs.filter((job) => checkedIds.has(job.id)))}><Lightning size={15} />批量分析{checkedIds.size ? `（${checkedIds.size}）` : ''}</button></div><div className="table-scroll"><table><thead><tr><th className="checkbox-cell"><input type="checkbox" checked={allVisibleChecked} onChange={toggleAll} aria-label="全选当前列表" /></th><th>职位</th><th>公司</th><th>匹配度</th><th>建议</th><th>操作</th></tr></thead><tbody>{items.map((job) => { const itemAnalysis = data.analyses[job.id]; return <tr key={job.id} className={selected?.id === job.id ? 'is-selected' : ''} onClick={() => setSelectedId(job.id)}><td className="checkbox-cell"><input type="checkbox" checked={checkedIds.has(job.id)} onClick={(event) => event.stopPropagation()} onChange={() => toggleJob(job.id)} aria-label={`选择 ${job.title}`} /></td><td><strong>{job.title}</strong><small>{job.city} · {job.experience}</small></td><td>{job.company}</td><td><Score analysis={itemAnalysis} compact /></td><td><Recommendation recommendation={itemAnalysis?.recommendation} /></td><td><button className="table-action" disabled={busyIds.has(job.id)} onClick={(event) => { event.stopPropagation(); void analyzeJobs([job]); }}>{busyIds.has(job.id) ? '分析中' : itemAnalysis ? '重分析' : '分析'}</button></td></tr>; })}</tbody></table></div></section><Inspector job={selected} analysis={analysis} busy={selected ? busyIds.has(selected.id) : false} onAnalyze={() => selected && void analyzeJobs([selected])} /></div></div>;
}

function Inspector({ job, analysis, busy, onAnalyze }: { job?: Job; analysis?: JobAnalysis; busy: boolean; onAnalyze: () => void }) {
  if (!job) return <aside className="surface empty-state">选择一个职位查看详情</aside>;
  return <aside className="surface inspector"><div className="inspector-head"><div><h2>{job.title}</h2><p>{job.company} · {job.city}</p></div><Score analysis={analysis} /></div><div className="inspector-scroll"><section className="inspector-section analysis-result"><div className="section-heading"><h3>分析结果</h3><button className="button button-primary" disabled={busy} onClick={onAnalyze}><Lightning size={15} />{busy ? '分析中…' : analysis ? '重新分析' : '分析当前职位'}</button></div>{analysis ? <><div className="inspector-summary"><Recommendation recommendation={analysis.recommendation} /><p>{analysis.summary}</p>{analysis.nextAction && <div className="next-action"><strong>下一步</strong><span>{analysis.nextAction}</span></div>}</div><InfoGroup title="匹配优势" icon={<CheckCircle size={16} />} items={[...analysis.matchedSkills, ...analysis.strengths]} tone="success" /><InfoGroup title="需要补充" icon={<WarningCircle size={16} />} items={[...analysis.missingSkills, ...analysis.softGaps]} tone="warning" /></> : <div className="analysis-empty">尚未分析</div>}</section><section className="inspector-section job-detail"><div className="section-heading"><h3>职位详情</h3>{job.url && job.url !== '#' && <a href={job.url} target="_blank" rel="noreferrer">打开原职位</a>}</div><dl><div><dt>薪资</dt><dd>{job.salary || '未注明'}</dd></div><div><dt>经验</dt><dd>{job.experience || '未注明'}</dd></div><div><dt>学历</dt><dd>{job.education || '未注明'}</dd></div><div><dt>地点</dt><dd>{[job.city, job.district].filter(Boolean).join(' · ') || '未注明'}</dd></div></dl>{job.skills.length > 0 && <div className="detail-block"><strong>技能要求</strong><div className="tag-list">{job.skills.map((skill) => <span key={skill}>{skill}</span>)}</div></div>}<div className="detail-block"><strong>职位描述</strong><p>{job.description || '暂无职位描述'}</p></div></section></div></aside>;
}

function Score({ analysis, compact = false }: { analysis?: JobAnalysis; compact?: boolean }) { const percent = analysisScoreToPercent(analysis?.scoreOverall); if (percent == null) return <span className="score score-empty">—</span>; return <span className={`score ${compact ? 'score-compact' : ''}`}><strong>{percent}%</strong>{!compact && <small>{analysis!.scoreOverall.toFixed(1)} / 5</small>}</span>; }
function Recommendation({ recommendation }: { recommendation?: JobAnalysis['recommendation'] }) { const label = recommendation === 'apply' ? '建议投递' : recommendation === 'consider' ? '可以考虑' : recommendation === 'skip' ? '暂不匹配' : '待分析'; return <span className={`status-pill status-${recommendation ?? 'muted'}`}>{recommendation ? <CheckCircle size={13} /> : <Circle size={13} />}{label}</span>; }
function InfoGroup({ title, icon, items, tone }: { title: string; icon: ReactNode; items: string[]; tone: 'success' | 'warning' }) { const uniqueItems = [...new Set(items)].filter(Boolean); return <section className={`info-group info-${tone}`}><h3>{icon}{title}</h3>{uniqueItems.length ? <div className="tag-list">{uniqueItems.map((item) => <span key={item}>{item}</span>)}</div> : <p className="muted small">暂无</p>}</section>; }
function filterJobs(data: WorkbenchData, filter: Filter) { return [...data.jobs].filter((job) => filter === 'all' || (filter === 'pending' ? !data.analyses[job.id] : data.analyses[job.id]?.recommendation === filter)).sort((left, right) => (data.analyses[right.id]?.scoreOverall ?? -1) - (data.analyses[left.id]?.scoreOverall ?? -1)); }
function getCounts(data: WorkbenchData): Record<Filter, number> { return { all: data.jobs.length, pending: data.jobs.filter((job) => !data.analyses[job.id]).length, apply: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'apply').length, consider: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'consider').length, skip: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'skip').length }; }
function filterLabel(filter: Filter) { return ({ all: '全部', pending: '待分析', apply: '建议投递', consider: '可以考虑', skip: '暂不匹配' })[filter]; }
function createDemoAnalysis(job: Job, profileId: string): JobAnalysis { return { id: `${job.id}-analysis`, jobId: job.id, profileId, scoreOverall: 3.9, recommendation: 'consider', roleType: job.title, matchedSkills: job.skills.slice(0, 3), missingSkills: [], hardStops: [], softGaps: ['行业案例还可补充'], strengths: ['技能关键词与岗位方向匹配'], risks: [], salaryFit: 'good', locationFit: 'match', summary: '该岗位与当前画像基本匹配，建议在简历中突出相关项目成果。', nextAction: '补充一项与岗位技能直接相关的量化成果。', confidence: 'medium', provider: 'demo', model: 'demo', promptVersion: 'workbench-demo', analyzedAt: new Date().toISOString() }; }
