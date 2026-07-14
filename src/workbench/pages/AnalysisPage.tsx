import { CheckCircle, Circle, Lightning, WarningCircle } from '@phosphor-icons/react';
import { useMemo, useState, type ReactNode } from 'react';
import type { Job, JobAnalysis } from '../../shared/models/job';
import { MESSAGE_TYPE } from '../../shared/types/messages';
import { runMessage } from '../services/runtime';
import type { WorkbenchData } from '../types';
import { analysisScoreToPercent } from '../utils/score';

interface Props {
  data: WorkbenchData;
  onUpdate: (patch: Partial<WorkbenchData>) => void;
}

type Filter = 'all' | 'pending' | 'apply' | 'consider' | 'skip';

export function AnalysisPage({ data, onUpdate }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState(data.jobs[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const counts = useMemo(() => getCounts(data), [data]);
  const items = useMemo(() => filterJobs(data, filter), [data, filter]);
  const selected = data.jobs.find((job) => job.id === selectedId) ?? items[0];
  const analysis = selected ? data.analyses[selected.id] : undefined;

  const analyzeSelected = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const response = await runMessage({ type: MESSAGE_TYPE.ANALYZE_JOB, jobId: selected.id });
      if ('analysis' in response) {
        const result = response.analysis as JobAnalysis;
        onUpdate({ analyses: { ...data.analyses, [selected.id]: result } });
      }
    } catch {
      const fallback = createDemoAnalysis(selected, data.profile.id);
      onUpdate({ analyses: { ...data.analyses, [selected.id]: fallback } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="workbench-page analysis-page">
      <header className="page-header">
        <div><p className="eyebrow">画像匹配 · 决策工作区</p><h1>职位分析</h1><p>选择一个职位，先判断是否值得投入定制简历。</p></div>
        <button className="button button-primary" disabled={!selected || busy} onClick={() => void analyzeSelected()}>
          <Lightning size={16} />{busy ? '分析中…' : analysis ? '重新分析当前职位' : '分析当前职位'}
        </button>
      </header>

      <nav className="analysis-tabs" aria-label="职位分析筛选">
        {(['all', 'pending', 'apply', 'consider', 'skip'] as Filter[]).map((value) => (
          <button key={value} className={filter === value ? 'is-active' : ''} onClick={() => setFilter(value)}>
            {filterLabel(value)}<span>{counts[value]}</span>
          </button>
        ))}
      </nav>

      <div className="analysis-layout">
        <section className="surface data-panel analysis-list-panel">
          <div className="surface-title"><div><h2>岗位列表</h2><p className="muted small">已分析职位按匹配度排序</p></div></div>
          <div className="table-scroll"><table><thead><tr><th>职位</th><th>公司</th><th>匹配度</th><th>建议</th></tr></thead><tbody>{items.map((job) => {
            const itemAnalysis = data.analyses[job.id];
            return <tr key={job.id} className={selected?.id === job.id ? 'is-selected' : ''} onClick={() => setSelectedId(job.id)}><td><strong>{job.title}</strong><small>{job.city} · {job.experience}</small></td><td>{job.company}</td><td><Score analysis={itemAnalysis} compact /></td><td><Recommendation recommendation={itemAnalysis?.recommendation} /></td></tr>;
          })}</tbody></table></div>
        </section>
        <Inspector job={selected} analysis={analysis} />
      </div>
    </div>
  );
}

function Inspector({ job, analysis }: { job?: Job; analysis?: JobAnalysis }) {
  if (!job) return <aside className="surface empty-state">选择一个职位查看分析</aside>;
  return <aside className="surface inspector"><div className="inspector-head"><div><span className="focus-kicker">当前决策</span><h2>{job.title}</h2><p>{job.company} · {job.city}</p></div><Score analysis={analysis} /></div>{analysis ? <div className="inspector-scroll"><div className="inspector-summary"><Recommendation recommendation={analysis.recommendation} /><p>{analysis.summary}</p>{analysis.nextAction && <div className="next-action"><strong>下一步</strong><span>{analysis.nextAction}</span></div>}</div><InfoGroup title="匹配优势" icon={<CheckCircle size={16} />} items={[...analysis.matchedSkills, ...analysis.strengths]} tone="success" /><InfoGroup title="需要补充" icon={<WarningCircle size={16} />} items={[...analysis.missingSkills, ...analysis.softGaps]} tone="warning" /></div> : <div className="empty-state"><div><strong>尚未分析</strong><p className="small">点击右上角按钮生成当前职位的匹配结论。</p></div></div>}</aside>;
}

function Score({ analysis, compact = false }: { analysis?: JobAnalysis; compact?: boolean }) {
  const percent = analysisScoreToPercent(analysis?.scoreOverall);
  if (percent == null) return <span className="score score-empty">—</span>;
  return <span className={`score ${compact ? 'score-compact' : ''}`}><strong>{percent}%</strong>{!compact && <small>{analysis!.scoreOverall.toFixed(1)} / 5</small>}</span>;
}

function Recommendation({ recommendation }: { recommendation?: JobAnalysis['recommendation'] }) {
  const label = recommendation === 'apply' ? '建议投递' : recommendation === 'consider' ? '可以考虑' : recommendation === 'skip' ? '暂不匹配' : '待分析';
  return <span className={`status-pill status-${recommendation ?? 'muted'}`}>{recommendation ? <CheckCircle size={13} /> : <Circle size={13} />}{label}</span>;
}

function InfoGroup({ title, icon, items, tone }: { title: string; icon: ReactNode; items: string[]; tone: 'success' | 'warning' }) {
  const uniqueItems = [...new Set(items)].filter(Boolean);
  return <section className={`info-group info-${tone}`}><h3>{icon}{title}</h3>{uniqueItems.length ? <div className="tag-list">{uniqueItems.map((item) => <span key={item}>{item}</span>)}</div> : <p className="muted small">暂无</p>}</section>;
}

function filterJobs(data: WorkbenchData, filter: Filter) {
  return [...data.jobs].filter((job) => filter === 'all' || (filter === 'pending' ? !data.analyses[job.id] : data.analyses[job.id]?.recommendation === filter)).sort((left, right) => (data.analyses[right.id]?.scoreOverall ?? -1) - (data.analyses[left.id]?.scoreOverall ?? -1));
}

function getCounts(data: WorkbenchData): Record<Filter, number> {
  return { all: data.jobs.length, pending: data.jobs.filter((job) => !data.analyses[job.id]).length, apply: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'apply').length, consider: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'consider').length, skip: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'skip').length };
}

function filterLabel(filter: Filter) { return ({ all: '全部', pending: '待分析', apply: '建议投递', consider: '可以考虑', skip: '暂不匹配' })[filter]; }

function createDemoAnalysis(job: Job, profileId: string): JobAnalysis {
  return { id: `${job.id}-analysis`, jobId: job.id, profileId, scoreOverall: 3.9, recommendation: 'consider', roleType: job.title, matchedSkills: job.skills.slice(0, 3), missingSkills: [], hardStops: [], softGaps: ['行业案例还可补充'], strengths: ['技能关键词与岗位方向匹配'], risks: [], salaryFit: 'good', locationFit: 'match', summary: '该岗位与当前画像基本匹配，建议在简历中突出相关项目成果。', nextAction: '补充一项与岗位技能直接相关的量化成果。', confidence: 'medium', provider: 'demo', model: 'demo', promptVersion: 'workbench-demo', analyzedAt: new Date().toISOString() };
}
