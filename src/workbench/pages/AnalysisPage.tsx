import { CheckCircle, Circle, Lightning, WarningCircle } from '@phosphor-icons/react';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Job, JobAnalysis } from '../../shared/models/job';
import { hasAiProviderConfig } from '../../shared/config/ai';
import { MESSAGE_TYPE } from '../../shared/types/messages';
import { PageLayout, ToolbarPanel } from '../components/PageLayout';
import { useAiOperationOverlay } from '../components/AiOperationOverlay';
import type { Notify } from '../components/Toast';
import { isAbortError, runMessage } from '../services/runtime';
import type { WorkbenchData } from '../types';
import { analysisScoreToPercent } from '../utils/score';
import { filterJobsBySearch } from '../utils/job-search';

/** 连续硬失败次数达到后熔断（超时/鉴权等一次就停，避免 60 条逐条空等） */
const BATCH_HARD_FAIL_LIMIT = 1;
/** 单条分析：UI ↔ background 消息硬超时（需略大于模型请求超时） */
const ANALYZE_MESSAGE_TIMEOUT_MS = 190_000;

interface Props {
  data: WorkbenchData;
  onUpdate: (patch: Partial<WorkbenchData>) => void;
  onNotify: Notify;
  searchQuery?: string;
  /** 分析进行中时通知外壳暂停静默刷新 */
  onAnalyzingChange?: (busy: boolean) => void;
}

type Filter = 'all' | 'pending' | 'apply' | 'consider' | 'skip';

const FILTERS: Filter[] = ['all', 'pending', 'apply', 'consider', 'skip'];

export interface BatchProgress {
  total: number;
  done: number;
  failed: number;
  currentTitle: string;
}

export function AnalysisPage({ data, searchQuery = '', onUpdate, onNotify, onAnalyzingChange }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState(data.jobs[0]?.id ?? '');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stopAnalysis = useCallback(() => abortControllerRef.current?.abort(), []);
  const counts = useMemo(() => getCounts(data, searchQuery), [data, searchQuery]);
  const items = useMemo(() => filterJobs(data, filter, searchQuery), [data, filter, searchQuery]);
  const selected = items.find((job) => job.id === selectedId) ?? items[0];
  const analysis = selected ? usableAnalysis(data.analyses[selected.id]) : undefined;
  const allVisibleChecked = items.length > 0 && items.every((job) => checkedIds.has(job.id));
  const visibleIds = new Set(items.map((job) => job.id));
  const selectedVisible = data.jobs.filter((job) => visibleIds.has(job.id) && checkedIds.has(job.id));
  const isBatchRunning = batchProgress !== null;
  const apiReady = hasAiProviderConfig(data.settings);
  useAiOperationOverlay({
    active: Boolean(batchProgress),
    kind: 'analysis',
    title: batchProgress?.total === 1
      ? '正在分析当前职位'
      : `正在分析第 ${Math.min((batchProgress?.done ?? 0) + 1, batchProgress?.total ?? 1)} / ${batchProgress?.total ?? 1} 个职位`,
    progress: {
      total: batchProgress?.total ?? 1,
      done: batchProgress?.done ?? 0,
      failed: batchProgress?.failed,
      currentLabel: batchProgress?.currentTitle ?? ''
    },
    onCancel: stopAnalysis
  });

  const toggleAll = () => setCheckedIds((current) => {
    const next = new Set(current);
    if (allVisibleChecked) items.forEach((job) => next.delete(job.id));
    else items.forEach((job) => next.add(job.id));
    return next;
  });

  const toggleJob = (jobId: string) => setCheckedIds((current) => {
    const next = new Set(current);
    if (next.has(jobId)) next.delete(jobId);
    else next.add(jobId);
    return next;
  });

  const analyzeJobs = async (jobs: Job[]) => {
    if (!jobs.length || isBatchRunning) return;

    if (!apiReady) {
      onNotify('请先在 API 设置中配置并测试模型连接，再开始分析。', 'warning');
      return;
    }

    setBusyIds(new Set(jobs.map((job) => job.id)));
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    onAnalyzingChange?.(true);
    setBatchProgress({ total: jobs.length, done: 0, failed: 0, currentTitle: jobs[0]?.title ?? '' });

    const nextAnalyses = { ...data.analyses };
    let failed = 0;
    let consecutiveHardFails = 0;
    let lastError = '';
    let circuitBroken = false;
    let cancelled = false;

    try {
      for (let index = 0; index < jobs.length; index += 1) {
        const job = jobs[index];
        setBatchProgress({
          total: jobs.length,
          done: index,
          failed,
          currentTitle: job.title
        });

        try {
          const response = await runMessage(
            { type: MESSAGE_TYPE.ANALYZE_JOB, jobId: job.id },
            { timeoutMs: ANALYZE_MESSAGE_TIMEOUT_MS, signal: abortController.signal }
          );
          if ('analysis' in response && response.analysis) {
            nextAnalyses[job.id] = response.analysis as JobAnalysis;
            consecutiveHardFails = 0;
          } else {
            throw new Error('Background 未返回分析结果');
          }
        } catch (cause) {
          if (isAbortError(cause)) {
            cancelled = true;
            break;
          }
          lastError = cause instanceof Error ? cause.message : '分析失败';
          failed += 1;

          if (isHardApiFailure(lastError)) {
            consecutiveHardFails += 1;
          } else {
            consecutiveHardFails = 0;
          }

          // API 地址错误/鉴权失败/超时等：立即停止，剩余岗位继续保持“未分析”
          if (consecutiveHardFails >= BATCH_HARD_FAIL_LIMIT && index + 1 < jobs.length) {
            circuitBroken = true;
            onUpdate({ analyses: { ...nextAnalyses } });
            setBatchProgress({
              total: jobs.length,
              done: index + 1,
              failed,
              currentTitle: job.title
            });
            break;
          }
        }

        onUpdate({ analyses: { ...nextAnalyses } });
        setBatchProgress({
          total: jobs.length,
          done: index + 1,
          failed,
          currentTitle: job.title
        });
      }

      if (cancelled) {
        onNotify('已停止等待，未开始的职位不会继续分析。', 'warning');
      } else if (circuitBroken) {
        onNotify(
          `API 连续失败，已停止批量分析。${lastError ? `原因：${lastError}` : '请检查 API 设置。'}`,
          'error'
        );
      } else if (failed === 0) {
        onNotify(`已完成 ${jobs.length} 个职位分析`, 'success');
      } else if (failed === jobs.length) {
        onNotify(
          `分析未成功，职位仍保持“未分析”。${lastError ? `原因：${lastError}` : '请到 API 设置检查配置。'}`,
          'warning'
        );
      } else {
        onNotify(
          `已完成 ${jobs.length - failed} 个，${failed} 个仍保持“未分析”。${lastError ? `原因：${lastError}` : ''}`,
          'warning'
        );
      }

      if (!cancelled) {
        setCheckedIds((current) => {
          const next = new Set(current);
          for (const job of jobs) next.delete(job.id);
          return next;
        });
      }
    } finally {
      if (abortControllerRef.current === abortController) abortControllerRef.current = null;
      setBusyIds(new Set());
      setBatchProgress(null);
      onAnalyzingChange?.(false);
    }
  };

  return (
    <>
      <PageLayout
        title="职位分析"
        className="analysis-page"
        toolbar={(
          <ToolbarPanel ariaLabel="职位分析筛选" className="analysis-filter-bar">
            <nav className="analysis-tabs">
              {FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={filter === value ? 'is-active' : ''}
                  onClick={() => setFilter(value)}
                  disabled={isBatchRunning}
                >
                  {filterLabel(value)}
                  <span>{counts[value]}</span>
                </button>
              ))}
            </nav>
            <div className="analysis-toolbar-actions">
              <p className="analysis-selection muted small">
                已选择 {checkedIds.size} 条 · 当前列表 {items.length} 条
              </p>
              <button
                className="button button-primary"
                disabled={!selectedVisible.length || isBatchRunning}
                title={!apiReady ? '请先配置 API' : selectedVisible.length ? undefined : '请先选择职位'}
                onClick={() => void analyzeJobs(selectedVisible)}
              >
                <Lightning size={16} />
                {`分析已选职位（${selectedVisible.length}）`}
              </button>
            </div>
          </ToolbarPanel>
        )}
      >
        <div className="analysis-layout">
          <section className="surface data-panel page-table-panel analysis-list-panel">
            <div className="table-scroll">
              <table>
              <thead>
                <tr>
                  <th className="checkbox-cell">
                    <input
                      type="checkbox"
                      checked={allVisibleChecked}
                      onChange={toggleAll}
                      aria-label="全选当前列表"
                    />
                  </th>
                  <th>职位</th>
                  <th>公司</th>
                  <th>匹配度</th>
                  <th>建议</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((job) => {
                  const itemAnalysis = usableAnalysis(data.analyses[job.id]);
                  return (
                    <tr
                      key={job.id}
                      className={selected?.id === job.id ? 'is-selected' : ''}
                      onClick={() => setSelectedId(job.id)}
                    >
                      <td className="checkbox-cell">
                        <input
                          type="checkbox"
                          checked={checkedIds.has(job.id)}
                          onClick={(event) => event.stopPropagation()}
                          onChange={() => toggleJob(job.id)}
                          aria-label={`选择 ${job.title}`}
                        />
                      </td>
                      <td>
                        <strong>{job.title}</strong>
                        <small>{job.city} · {job.experience}</small>
                      </td>
                      <td>{job.company}</td>
                      <td><Score analysis={itemAnalysis} compact /></td>
                      <td><Recommendation recommendation={itemAnalysis?.recommendation} /></td>
                      <td>
                        <button
                          className="table-action"
                          disabled={busyIds.has(job.id)}
                          onClick={(event) => {
                            event.stopPropagation();
                            void analyzeJobs([job]);
                          }}
                        >
                          {busyIds.has(job.id) ? '分析中' : itemAnalysis ? '重分析' : '分析'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </section>

          <Inspector
            job={selected}
            analysis={analysis}
            busy={selected ? busyIds.has(selected.id) : false}
            onAnalyze={() => selected && void analyzeJobs([selected])}
          />
        </div>
      </PageLayout>

    </>
  );
}

function Inspector({
  job,
  analysis,
  busy,
  onAnalyze
}: {
  job?: Job;
  analysis?: JobAnalysis;
  busy: boolean;
  onAnalyze: () => void;
}) {
  if (!job) {
    return <aside className="surface empty-state">选择一个职位查看详情</aside>;
  }

  return (
    <aside className="surface inspector">
      <div className="inspector-head">
        <div>
          <h2>{job.title}</h2>
          <p>{job.company} · {job.city}</p>
        </div>
        <Score analysis={analysis} />
      </div>
      <div className="inspector-scroll">
        <section className="inspector-section analysis-result">
          <div className="section-heading">
            <h3>分析结果</h3>
            <button className="button button-accent" disabled={busy} onClick={onAnalyze}>
              <Lightning size={15} />
              {busy ? '分析中…' : analysis ? '重新分析此职位' : '分析此职位'}
            </button>
          </div>
          {analysis ? (
            <>
              <div className="inspector-summary">
                <div className="analysis-meta">
                  <Recommendation recommendation={analysis.recommendation} />
                  {isDemoAnalysis(analysis) && (
                    <span className="status-pill status-warning">本地占位 · 非 AI 评分</span>
                  )}
                </div>
                <p>{analysis.summary}</p>
                {!isDemoAnalysis(analysis) && (
                  <p className="analysis-score-hint muted small">
                    分数 {analysis.scoreOverall.toFixed(1)} / 5（界面 {analysisScoreToPercent(analysis.scoreOverall)}%），
                    由模型 {analysis.provider}/{analysis.model} 综合画像与职位后给出
                  </p>
                )}
                {analysis.nextAction && (
                  <div className="next-action">
                    <strong>下一步</strong>
                    <span>{analysis.nextAction}</span>
                  </div>
                )}
              </div>
              <InfoGroup
                title="匹配优势"
                icon={<CheckCircle size={16} />}
                items={[...analysis.matchedSkills, ...analysis.strengths]}
                tone="success"
              />
              <InfoGroup
                title="需要补充"
                icon={<WarningCircle size={16} />}
                items={[...analysis.missingSkills, ...analysis.softGaps, ...analysis.hardStops, ...analysis.risks]}
                tone="warning"
              />
            </>
          ) : (
            <div className="analysis-empty">尚未分析</div>
          )}
        </section>
        <section className="inspector-section job-detail">
          <div className="section-heading">
            <h3>职位详情</h3>
            {job.url && job.url !== '#' && (
              <a href={job.url} target="_blank" rel="noreferrer">打开原职位</a>
            )}
          </div>
          <dl>
            <div><dt>薪资</dt><dd>{job.salary || '未注明'}</dd></div>
            <div><dt>经验</dt><dd>{job.experience || '未注明'}</dd></div>
            <div><dt>学历</dt><dd>{job.education || '未注明'}</dd></div>
            <div><dt>地点</dt><dd>{[job.city, job.district].filter(Boolean).join(' · ') || '未注明'}</dd></div>
          </dl>
          {job.skills.length > 0 && (
            <div className="detail-block">
              <strong>技能要求</strong>
              <div className="tag-list">{job.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
            </div>
          )}
          <div className="detail-block">
            <strong>职位描述</strong>
            <p>{formatDescription(job.description)}</p>
          </div>
        </section>
      </div>
    </aside>
  );
}

function Score({ analysis, compact = false }: { analysis?: JobAnalysis; compact?: boolean }) {
  if (!analysis) return <span className="score score-empty">—</span>;
  if (isDemoAnalysis(analysis)) {
    return (
      <span className={`score score-empty ${compact ? 'score-compact' : ''}`}>
        <strong>—</strong>
        {!compact && <small>未真实评分</small>}
      </span>
    );
  }
  const percent = analysisScoreToPercent(analysis.scoreOverall);
  if (percent == null) return <span className="score score-empty">—</span>;
  return (
    <span className={`score ${compact ? 'score-compact' : ''}`}>
      <strong>{percent}%</strong>
      {!compact && <small>{analysis.scoreOverall.toFixed(1)} / 5</small>}
    </span>
  );
}

function isDemoAnalysis(analysis: JobAnalysis) {
  return analysis.provider === 'demo' || analysis.model === 'demo' || analysis.promptVersion.includes('demo');
}

function usableAnalysis(analysis?: JobAnalysis): JobAnalysis | undefined {
  return analysis && !isDemoAnalysis(analysis) ? analysis : undefined;
}

/** 配置错误 / 超时 / 鉴权失败等，继续重试基本没意义 */
function isHardApiFailure(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes('超时')
    || text.includes('timeout')
    || text.includes('无法连接')
    || text.includes('failed to fetch')
    || text.includes('network')
    || text.includes('请先在 api')
    || text.includes('未配置')
    || text.includes('not configured')
    || text.includes('host_permissions')
    || text.includes('401')
    || text.includes('403')
    || text.includes('404')
    || text.includes('连接失败')
    || text.includes('api 请求失败')
    || text.includes('ai 请求失败')
    || text.includes('upstream_request_failed')
    || text.includes('官方服务请求失败')
    || text.includes('background 响应超时')
    || text.includes('请求超时')
  );
}

function Recommendation({ recommendation }: { recommendation?: JobAnalysis['recommendation'] }) {
  const label = recommendation === 'apply'
    ? '建议投递'
    : recommendation === 'consider'
      ? '可以考虑'
      : recommendation === 'skip'
        ? '暂不匹配'
        : '待分析';
  return (
    <span className={`status-pill status-${recommendation ?? 'muted'}`}>
      {recommendation ? <CheckCircle size={13} /> : <Circle size={13} />}
      {label}
    </span>
  );
}

function InfoGroup({
  title,
  icon,
  items,
  tone
}: {
  title: string;
  icon: ReactNode;
  items: string[];
  tone: 'success' | 'warning';
}) {
  const uniqueItems = [...new Set(items)].filter(Boolean);
  return (
    <section className={`info-group info-${tone}`}>
      <h3>{icon}{title}</h3>
      {uniqueItems.length
        ? <div className="tag-list">{uniqueItems.map((item) => <span key={item}>{item}</span>)}</div>
        : <p className="muted small">暂无</p>}
    </section>
  );
}

function formatDescription(description?: string) {
  if (!description) return '暂无职位描述';
  // 采集偶发把字面量 <br> 写进文本，展示时转成换行
  return description
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&lt;br\s*\/?&gt;/gi, '\n');
}

function filterJobs(data: WorkbenchData, filter: Filter, searchQuery: string) {
  return [...filterJobsBySearch(data.jobs, searchQuery)]
    .filter((job) => (
      filter === 'all'
      || (filter === 'pending'
        ? !usableAnalysis(data.analyses[job.id])
        : usableAnalysis(data.analyses[job.id])?.recommendation === filter)
    ))
    .sort((left, right) => (
      (usableAnalysis(data.analyses[right.id])?.scoreOverall ?? -1)
      - (usableAnalysis(data.analyses[left.id])?.scoreOverall ?? -1)
    ));
}

function getCounts(data: WorkbenchData, searchQuery: string): Record<Filter, number> {
  const jobs = filterJobsBySearch(data.jobs, searchQuery);
  return {
    all: jobs.length,
    pending: jobs.filter((job) => !usableAnalysis(data.analyses[job.id])).length,
    apply: jobs.filter((job) => usableAnalysis(data.analyses[job.id])?.recommendation === 'apply').length,
    consider: jobs.filter((job) => usableAnalysis(data.analyses[job.id])?.recommendation === 'consider').length,
    skip: jobs.filter((job) => usableAnalysis(data.analyses[job.id])?.recommendation === 'skip').length
  };
}

function filterLabel(filter: Filter) {
  return ({
    all: '全部',
    pending: '待分析',
    apply: '建议投递',
    consider: '可以考虑',
    skip: '暂不匹配'
  })[filter];
}
