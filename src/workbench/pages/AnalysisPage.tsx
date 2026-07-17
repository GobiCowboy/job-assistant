import { CheckCircle, Circle, Lightning, WarningCircle, X } from '@phosphor-icons/react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Job, JobAnalysis } from '../../shared/models/job';
import { hasAiProviderConfig } from '../../shared/config/ai';
import { MESSAGE_TYPE } from '../../shared/types/messages';
import { PageLayout, ToolbarPanel } from '../components/PageLayout';
import type { Notify } from '../components/Toast';
import { runMessage } from '../services/runtime';
import type { WorkbenchData } from '../types';
import { analysisScoreToPercent } from '../utils/score';

/** 连续硬失败次数达到后熔断（超时/鉴权等一次就停，避免 60 条逐条空等） */
const BATCH_HARD_FAIL_LIMIT = 1;
/** 单条分析：UI ↔ background 消息硬超时（需略大于模型请求超时） */
const ANALYZE_MESSAGE_TIMEOUT_MS = 100_000;

interface Props {
  data: WorkbenchData;
  onUpdate: (patch: Partial<WorkbenchData>) => void;
  onNotify: Notify;
  /** 分析进行中时通知外壳暂停静默刷新 */
  onAnalyzingChange?: (busy: boolean) => void;
}

type Filter = 'all' | 'pending' | 'apply' | 'consider' | 'skip';

const FILTERS: Filter[] = ['all', 'pending', 'apply', 'consider', 'skip'];

interface BatchProgress {
  total: number;
  done: number;
  failed: number;
  currentTitle: string;
}

export function AnalysisPage({ data, onUpdate, onNotify, onAnalyzingChange }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState(data.jobs[0]?.id ?? '');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const cancelBatchRef = useRef(false);
  const counts = useMemo(() => getCounts(data), [data]);
  const items = useMemo(() => filterJobs(data, filter), [data, filter]);
  const selected = data.jobs.find((job) => job.id === selectedId) ?? items[0];
  const analysis = selected ? data.analyses[selected.id] : undefined;
  const allVisibleChecked = items.length > 0 && items.every((job) => checkedIds.has(job.id));
  const selectedVisible = data.jobs.filter((job) => checkedIds.has(job.id));
  const isBatchRunning = batchProgress !== null;
  const progressPercent = batchProgress
    ? Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100)
    : 0;
  const apiReady = hasAiProviderConfig(data.settings);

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

    cancelBatchRef.current = false;
    setBusyIds(new Set(jobs.map((job) => job.id)));
    onAnalyzingChange?.(true);
    setBatchProgress({ total: jobs.length, done: 0, failed: 0, currentTitle: jobs[0]?.title ?? '' });

    const nextAnalyses = { ...data.analyses };
    let failed = 0;
    let consecutiveHardFails = 0;
    let lastError = '';
    let abortedByUser = false;
    let circuitBroken = false;

    try {
      for (let index = 0; index < jobs.length; index += 1) {
        if (cancelBatchRef.current) {
          abortedByUser = true;
          const skipReason = '用户取消了批量分析';
          for (let rest = index; rest < jobs.length; rest += 1) {
            const skipped = createFailedAnalysisPlaceholder(jobs[rest], data.profile.id, skipReason);
            nextAnalyses[jobs[rest].id] = skipped;
            failed += 1;
          }
          onUpdate({ analyses: { ...nextAnalyses } });
          break;
        }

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
            { timeoutMs: ANALYZE_MESSAGE_TIMEOUT_MS }
          );
          if ('analysis' in response && response.analysis) {
            nextAnalyses[job.id] = response.analysis as JobAnalysis;
            consecutiveHardFails = 0;
          } else {
            throw new Error('Background 未返回分析结果');
          }
        } catch (cause) {
          lastError = cause instanceof Error ? cause.message : '分析失败';
          const demo = createFailedAnalysisPlaceholder(job, data.profile.id, lastError);
          nextAnalyses[job.id] = demo;
          try {
            await runMessage({ type: MESSAGE_TYPE.SAVE_JOB_ANALYSIS, analysis: demo });
          } catch {
            // 持久化失败仍保留内存态
          }
          failed += 1;

          if (isHardApiFailure(lastError)) {
            consecutiveHardFails += 1;
          } else {
            consecutiveHardFails = 0;
          }

          // API 地址错误/鉴权失败/超时等：连续失败后熔断，剩余岗位直接标记失败
          if (consecutiveHardFails >= BATCH_HARD_FAIL_LIMIT && index + 1 < jobs.length) {
            circuitBroken = true;
            const restReason = `批量分析已熔断（连续 ${consecutiveHardFails} 次 API 失败）。${lastError}`;
            for (let rest = index + 1; rest < jobs.length; rest += 1) {
              const skipped = createFailedAnalysisPlaceholder(jobs[rest], data.profile.id, restReason);
              nextAnalyses[jobs[rest].id] = skipped;
              failed += 1;
              try {
                await runMessage({ type: MESSAGE_TYPE.SAVE_JOB_ANALYSIS, analysis: skipped });
              } catch {
                // ignore
              }
            }
            onUpdate({ analyses: { ...nextAnalyses } });
            setBatchProgress({
              total: jobs.length,
              done: jobs.length,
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

      if (abortedByUser) {
        onNotify(`已取消批量分析。已处理 ${jobs.length - (failed)} 条，其余已标记为取消。`, 'warning');
      } else if (circuitBroken) {
        onNotify(
          `API 连续失败，已停止批量分析。${lastError ? `原因：${lastError}` : '请检查 API 设置。'}`,
          'error'
        );
      } else if (failed === 0) {
        onNotify(`已完成 ${jobs.length} 个职位分析`, 'success');
      } else if (failed === jobs.length) {
        onNotify(
          `分析未成功调用模型，已写入失败占位。${lastError ? `原因：${lastError}` : '请到 API 设置检查配置。'}`,
          'warning'
        );
      } else {
        onNotify(
          `已完成 ${jobs.length} 个，其中 ${failed} 个失败占位。${lastError ? `原因：${lastError}` : ''}`,
          'warning'
        );
      }

      setCheckedIds((current) => {
        const next = new Set(current);
        for (const job of jobs) next.delete(job.id);
        return next;
      });
    } finally {
      cancelBatchRef.current = false;
      setBusyIds(new Set());
      setBatchProgress(null);
      onAnalyzingChange?.(false);
    }
  };

  const cancelBatch = () => {
    if (!isBatchRunning) return;
    cancelBatchRef.current = true;
    onNotify('正在取消批量分析…', 'info');
  };

  return (
    <PageLayout
      title="职位分析"
      className="analysis-page"
      actions={(
        isBatchRunning ? (
          <button className="button" onClick={cancelBatch}>
            <X size={16} />取消分析
          </button>
        ) : (
          <button
            className="button button-primary"
            disabled={!selectedVisible.length}
            title={!apiReady ? '请先配置 API' : undefined}
            onClick={() => void analyzeJobs(selectedVisible)}
          >
            <Lightning size={16} />
            {`批量分析${selectedVisible.length ? `（${selectedVisible.length}）` : ''}`}
          </button>
        )
      )}
      toolbar={(
        <ToolbarPanel
          ariaLabel={isBatchRunning ? '批量分析进度' : '职位分析筛选'}
          className={`analysis-filter-bar ${isBatchRunning ? 'is-progress' : ''}`}
        >
          {isBatchRunning && batchProgress ? (
            <div className="analysis-progress" role="status" aria-live="polite">
              <div className="analysis-progress-meta">
                <strong>正在批量分析</strong>
                <span>
                  {batchProgress.done}/{batchProgress.total}
                  {batchProgress.failed > 0 ? ` · 失败 ${batchProgress.failed}` : ''}
                  {' · '}
                  {progressPercent}%
                </span>
              </div>
              <div className="analysis-progress-track" aria-hidden="true">
                <span style={{ width: `${progressPercent}%` }} />
              </div>
              <div className="analysis-progress-footer">
                <p className="analysis-progress-current muted small">
                  {batchProgress.done < batchProgress.total
                    ? `当前：${batchProgress.currentTitle}`
                    : '即将完成…'}
                </p>
                <button type="button" className="button button-quiet analysis-cancel-inline" onClick={cancelBatch}>
                  <X size={14} />取消
                </button>
              </div>
            </div>
          ) : (
            <>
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
              <p className="analysis-selection muted small">
                已选择 {checkedIds.size} 条 · 当前列表 {items.length} 条
              </p>
            </>
          )}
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
                  const itemAnalysis = data.analyses[job.id];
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
            <button className="button button-primary" disabled={busy} onClick={onAnalyze}>
              <Lightning size={15} />
              {busy ? '分析中…' : analysis ? '重新分析' : '分析当前职位'}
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

function filterJobs(data: WorkbenchData, filter: Filter) {
  return [...data.jobs]
    .filter((job) => (
      filter === 'all'
      || (filter === 'pending' ? !data.analyses[job.id] : data.analyses[job.id]?.recommendation === filter)
    ))
    .sort((left, right) => (data.analyses[right.id]?.scoreOverall ?? -1) - (data.analyses[left.id]?.scoreOverall ?? -1));
}

function getCounts(data: WorkbenchData): Record<Filter, number> {
  return {
    all: data.jobs.length,
    pending: data.jobs.filter((job) => !data.analyses[job.id]).length,
    apply: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'apply').length,
    consider: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'consider').length,
    skip: data.jobs.filter((job) => data.analyses[job.id]?.recommendation === 'skip').length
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

/**
 * 模型调用失败时的占位结果。
 * 故意不伪造匹配分，避免「保险岗 vs 检测/AI 画像」这类错配还显示 78 分。
 */
function createFailedAnalysisPlaceholder(job: Job, profileId: string, reason: string): JobAnalysis {
  return {
    id: `${job.id}-analysis`,
    jobId: job.id,
    profileId,
    scoreOverall: 0,
    recommendation: 'skip',
    roleType: job.title,
    matchedSkills: [],
    missingSkills: job.skills.slice(0, 8),
    hardStops: ['模型分析未成功，当前结果不可作为投递依据'],
    softGaps: [],
    strengths: [],
    risks: [reason || '未知错误'],
    salaryFit: 'unknown',
    locationFit: 'unknown',
    summary: `【本地占位·非真实匹配】未能调用 AI 完成分析。原因：${reason || '未知'}。界面不会展示虚假匹配分，请配置 API 后重新分析。`,
    nextAction: '打开 API 设置，补全供应商 / Base URL / 模型 / API Key，测试连接成功后再点「重新分析」。',
    confidence: 'low',
    provider: 'demo',
    model: 'demo',
    promptVersion: 'workbench-demo-failed',
    analyzedAt: new Date().toISOString()
  };
}
