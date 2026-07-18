import {
  CaretDown,
  CaretRight,
  CheckCircle,
  Circle,
  DownloadSimple,
  MagicWand,
  Minus,
  PaperPlaneTilt,
  Plus,
  WarningCircle
} from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Job, JobAnalysis, ResumeDraft, ResumeDraftSection } from '../../shared/models/job';
import { MESSAGE_TYPE } from '../../shared/types/messages';
import { createResumeDocumentFromDraft } from '../../resume/document';
import {
  buildResumeHtmlDocument,
  buildResumePlan,
  getDefaultResumeTemplateId,
  isResumeTemplateId,
  listResumeTemplates,
  RESUME_A4_HEIGHT_PX,
  RESUME_A4_WIDTH_PX,
  type ResumeBucket,
  type ResumePlan,
  type ResumeStrategy,
  type ResumeTemplateId
} from '../../resume';
import { PageLayout } from '../components/PageLayout';
import type { Notify } from '../components/Toast';
import { runMessage, saveDocument, saveDrafts } from '../services/runtime';
import type { WorkbenchData } from '../types';
import { analysisScoreToPercent } from '../utils/score';

interface Props {
  data: WorkbenchData;
  onUpdate: (patch: Partial<WorkbenchData>) => void;
  onNotify?: Notify;
}

interface TargetJob {
  job: Job;
  analysis: JobAnalysis;
  strategy?: ResumeStrategy;
  bucket?: ResumeBucket;
}

/** 左侧简历筒：共用桶 或 重点定制（一岗一版） */
interface ResumeTube {
  id: string;
  kind: 'shared' | 'custom';
  title: string;
  angle: string;
  /** 预览/本地存储用（定制筒用独立 id） */
  bucket: ResumeBucket;
  /** 调用 background 生成时用的真实桶 id */
  apiBucketId: string;
  items: TargetJob[];
}

export function ResumePage({ data, onUpdate, onNotify }: Props) {
  const plan = useMemo(
    () => buildResumePlan(data.jobs, data.analyses, data.profile),
    [data.jobs, data.analyses, data.profile]
  );
  const targets = useMemo(() => buildTargetJobs(data, plan), [data, plan]);

  if (!targets.length) {
    return <EmptyResume hasJobs={data.jobs.length > 0} hasAnalyses={Object.keys(data.analyses).length > 0} />;
  }

  return (
    <ResumeWorkspace
      data={data}
      plan={plan}
      targets={targets}
      onUpdate={onUpdate}
      onNotify={onNotify}
    />
  );
}

function ResumeWorkspace({
  data,
  plan,
  targets,
  onUpdate,
  onNotify
}: {
  data: WorkbenchData;
  plan: ResumePlan;
  targets: TargetJob[];
  onUpdate: (patch: Partial<WorkbenchData>) => void;
  onNotify?: Notify;
}) {
  const templates = useMemo(() => listResumeTemplates(), []);
  const tubes = useMemo(() => buildResumeTubes(plan, targets), [plan, targets]);

  // 默认：所有可投岗位全选（无脑投扫一眼再减）
  const defaultSelected = useMemo(
    () => new Set(targets.map((item) => item.job.id)),
    [targets]
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(defaultSelected);
  const [focusJobId, setFocusJobId] = useState(targets[0]?.job.id ?? '');
  const [activeTubeId, setActiveTubeId] = useState(tubes[0]?.id ?? '');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    // 默认只展开第一个筒，其余折叠
    const map: Record<string, boolean> = {};
    tubes.forEach((tube, index) => {
      map[tube.id] = index !== 0;
    });
    return map;
  });
  const [busy, setBusy] = useState(false);
  const [generateProgress, setGenerateProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [templateId, setTemplateId] = useState<ResumeTemplateId>(getDefaultResumeTemplateId());
  const [leftTab, setLeftTab] = useState<'edit' | 'jd'>('edit');

  const activeTube = tubes.find((tube) => tube.id === activeTubeId) ?? tubes[0];
  const activeBucket = activeTube?.bucket;

  const [draft, setDraft] = useState<ResumeDraft | undefined>(() => (
    activeBucket ? data.resumeDrafts[activeBucket.id] : undefined
  ));

  useEffect(() => {
    if (!activeBucket) {
      setDraft(undefined);
      return;
    }
    setDraft(data.resumeDrafts[activeBucket.id]);
  }, [activeBucket?.id, data.resumeDrafts]);

  const focusTarget = targets.find((item) => item.job.id === focusJobId) ?? targets[0];
  const selectedTubes = tubes.filter((tube) => tube.items.some((item) => selectedIds.has(item.job.id)));
  const activeTubeJobCount = activeTube?.items.length ?? 0;
  const activeTubeSelectedCount = activeTube
    ? activeTube.items.filter((item) => selectedIds.has(item.job.id)).length
    : 0;

  /** 预览缩放：默认 auto=适应窗口；手动可加减，点「适应」回到自动 */
  const [zoomMode, setZoomMode] = useState<'auto' | 'manual'>('auto');
  const [manualScale, setManualScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const previewScale = zoomMode === 'auto' ? fitScale : manualScale;

  const bumpZoom = (delta: number) => {
    const base = zoomMode === 'auto' ? fitScale : manualScale;
    const next = clampPreviewScale(base + delta);
    setManualScale(next);
    setZoomMode('manual');
  };

  const resetZoomAuto = () => {
    setZoomMode('auto');
    setManualScale(fitScale);
  };

  // 预览：紧凑 A4，由 ResumeFitPreview 父级 scale；导出：1:1 打印稿
  const previewHtml = useMemo(() => {
    if (!activeBucket || !draft) return '';
    return buildResumeHtmlDocument(activeBucket, data.jobs, data.profile, draft, {
      templateId,
      documentMode: 'preview'
    });
  }, [activeBucket, data.jobs, data.profile, draft, templateId]);

  const exportDocumentHtml = useMemo(() => {
    if (!activeBucket || !draft) return '';
    return buildResumeHtmlDocument(activeBucket, data.jobs, data.profile, draft, {
      templateId,
      documentMode: 'print'
    });
  }, [activeBucket, data.jobs, data.profile, draft, templateId]);

  const persistDraft = async (bucket: ResumeBucket, next: ResumeDraft) => {
    const nextDocument = createResumeDocumentFromDraft(next, templateId);
    if (bucket.id === activeBucket?.id) {
      setDraft(next);
    }
    onUpdate({
      resumeDrafts: { ...data.resumeDrafts, [bucket.id]: next },
      resumeDocuments: { ...data.resumeDocuments, [bucket.id]: nextDocument }
    });
    await saveDrafts({ ...data.resumeDrafts, [bucket.id]: next });
    await saveDocument(nextDocument);
  };

  const updateSection = (index: number, patch: Partial<ResumeDraftSection>) => {
    if (!draft?.sections || !activeBucket) return;
    const sections = draft.sections.map((section, i) => (i === index ? { ...section, ...patch } : section));
    void persistDraft(activeBucket, { ...draft, sections });
  };

  const updateTitle = (title: string) => {
    if (!draft || !activeBucket) return;
    void persistDraft(activeBucket, { ...draft, title });
  };

  const toggleJob = (jobId: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
    setFocusJobId(jobId);
  };

  const selectAllInTube = (tube: ResumeTube, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const item of tube.items) {
        if (checked) next.add(item.job.id);
        else next.delete(item.job.id);
      }
      return next;
    });
  };

  const toggleCollapsed = (tubeId: string) => {
    setCollapsed((current) => ({ ...current, [tubeId]: !current[tubeId] }));
  };

  /** 打开本筒已选岗位 URL（多标签）；无链接仅提示 */
  const sendTubeJobs = async (tube: ResumeTube) => {
    const picked = tube.items.filter((item) => selectedIds.has(item.job.id));
    if (!picked.length) {
      onNotify?.('请先勾选本筒要打开的岗位', 'warning');
      return;
    }

    const withUrl = picked.filter((item) => isOpenableJobUrl(item.job.url));
    const missing = picked.filter((item) => !isOpenableJobUrl(item.job.url));

    if (!withUrl.length) {
      onNotify?.(
        `本筒已选 ${picked.length} 岗均无有效链接，无法打开`,
        'warning'
      );
      return;
    }

    await openJobUrls(withUrl.map((item) => item.job.url));

    if (missing.length) {
      onNotify?.(
        `已打开 ${withUrl.length} 个岗位；${missing.length} 个无链接已跳过`,
        'warning'
      );
    } else {
      onNotify?.(`已打开 ${withUrl.length} 个岗位页面`, 'success');
    }
  };

  const generateOne = async (tube: ResumeTube, jobIds: string[]) => {
    let nextDraft: ResumeDraft;
    try {
      const response = await runMessage(
        {
          type: MESSAGE_TYPE.GENERATE_RESUME_DRAFT,
          bucketId: tube.apiBucketId,
          templateId
        },
        { timeoutMs: 45_000 }
      );
      nextDraft = 'draft' in response ? response.draft : createDemoDraft(data, tube.bucket, jobIds);
    } catch {
      nextDraft = createDemoDraft(data, tube.bucket, jobIds);
    }
    nextDraft = {
      ...nextDraft,
      // 定制筒落到独立 storage key，避免和共用筒草稿互相覆盖
      bucketId: tube.bucket.id,
      targetJobs: jobIds,
      keywords: tube.bucket.sharedKeywords
    };
    await persistDraft(tube.bucket, nextDraft);
    return nextDraft;
  };

  /** 按勾选的简历筒批量生成（无脑投主路径） */
  const generateSelected = async () => {
    if (!selectedTubes.length) return;
    const existing = selectedTubes.filter((tube) => data.resumeDrafts[tube.bucket.id]);
    if (existing.length && !window.confirm(`将为 ${selectedTubes.length} 个简历筒生成/覆盖简历，是否继续？`)) {
      return;
    }

    setBusy(true);
    setGenerateProgress({ done: 0, total: selectedTubes.length, name: selectedTubes[0]?.title ?? '' });
    try {
      for (let index = 0; index < selectedTubes.length; index += 1) {
        const tube = selectedTubes[index];
        const jobIds = tube.items
          .filter((item) => selectedIds.has(item.job.id))
          .map((item) => item.job.id);
        if (!jobIds.length) continue;
        setGenerateProgress({ done: index, total: selectedTubes.length, name: tube.title });
        await generateOne(tube, jobIds);
        setGenerateProgress({ done: index + 1, total: selectedTubes.length, name: tube.title });
      }
      const first = selectedTubes[0];
      if (first) {
        setActiveTubeId(first.id);
        setLeftTab('edit');
      }
    } finally {
      setBusy(false);
      setGenerateProgress(null);
    }
  };

  const exportHtml = () => {
    if (!exportDocumentHtml) return;
    const url = URL.createObjectURL(new Blob([exportDocumentHtml], { type: 'text/html;charset=utf-8' }));
    const win = window.open(url, '_blank');
    if (win) {
      win.addEventListener('load', () => {
        try {
          win.focus();
          win.print();
        } catch {
          // ignore
        }
      });
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <PageLayout
      title="简历工作台"
      className="resume-page"
      actions={(
        <>
          <label className="resume-template-pick">
            <span>模板</span>
            <select
              value={templateId}
              onChange={(event) => {
                const value = event.target.value;
                if (isResumeTemplateId(value)) setTemplateId(value);
              }}
            >
              {templates.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <button className="button" disabled={!exportDocumentHtml} onClick={exportHtml}>
            <DownloadSimple size={16} />导出 / 打印
          </button>
          <button
            className="button button-primary"
            disabled={busy || !selectedTubes.length}
            onClick={() => void generateSelected()}
          >
            <MagicWand size={16} />
            {busy && generateProgress
              ? `生成中 ${generateProgress.done}/${generateProgress.total}`
              : `按选择生成（${selectedTubes.length} 筒）`}
          </button>
        </>
      )}
    >
      <div className="resume-workbench">
        <BucketPanel
          tubes={tubes}
          selectedIds={selectedIds}
          focusJobId={focusTarget?.job.id ?? ''}
          activeTubeId={activeTube?.id ?? ''}
          collapsed={collapsed}
          drafts={data.resumeDrafts}
          onToggleCollapse={toggleCollapsed}
          onSelectAll={selectAllInTube}
          onToggleJob={toggleJob}
          onSendTube={(tube) => void sendTubeJobs(tube)}
          onFocusJob={(jobId, tubeId) => {
            setFocusJobId(jobId);
            setActiveTubeId(tubeId);
            setLeftTab('jd');
          }}
          onFocusTube={(tubeId) => {
            setActiveTubeId(tubeId);
            setLeftTab('edit');
          }}
        />

        <section className="resume-work-pane surface">
          <div className="resume-work-tabs" role="tablist" aria-label="工作区">
            <button
              type="button"
              role="tab"
              className={leftTab === 'edit' ? 'is-active' : ''}
              aria-selected={leftTab === 'edit'}
              onClick={() => setLeftTab('edit')}
            >
              门面内容
            </button>
            <button
              type="button"
              role="tab"
              className={leftTab === 'jd' ? 'is-active' : ''}
              aria-selected={leftTab === 'jd'}
              onClick={() => setLeftTab('jd')}
            >
              JD 对照
            </button>
          </div>

          <div className="resume-work-body">
            {leftTab === 'edit' ? (
              draft ? (
                <ContentEditor
                  draft={draft}
                  onTitleChange={updateTitle}
                  onSectionChange={updateSection}
                />
              ) : (
                <div className="resume-empty resume-empty-compact">
                  <MagicWand size={24} />
                  <p>左侧勾选简历筒后，点「按选择生成」。默认已全选，扫一眼去掉不想投的即可。</p>
                  <button
                    className="button button-primary"
                    disabled={busy || !selectedTubes.length}
                    onClick={() => void generateSelected()}
                  >
                    按选择生成（{selectedTubes.length} 筒）
                  </button>
                </div>
              )
            ) : (
              <ComparePanel target={focusTarget} embedded />
            )}
          </div>
        </section>

        <section className="resume-preview-pane">
          <div className="resume-preview-head">
            <p className="resume-preview-meta">
              <strong className="resume-preview-title">{draft?.title || activeTube?.title || '模板预览'}</strong>
              <span className="resume-preview-sep">·</span>
              <span>{activeTube?.kind === 'custom' ? '重点定制' : '共用'}</span>
              <span className="resume-preview-sep">·</span>
              <span>
                本筒 {activeTubeSelectedCount}/{activeTubeJobCount}
              </span>
              <span className="resume-preview-zoom" role="group" aria-label="预览缩放">
                <button
                  type="button"
                  className="resume-zoom-btn"
                  onClick={() => bumpZoom(-PREVIEW_ZOOM_STEP)}
                  disabled={previewScale <= PREVIEW_ZOOM_MIN + 1e-6}
                  aria-label="缩小"
                  title="缩小"
                >
                  <Minus size={12} weight="bold" />
                </button>
                <button
                  type="button"
                  className={`resume-zoom-value ${zoomMode === 'auto' ? 'is-auto' : ''}`}
                  onClick={resetZoomAuto}
                  title={zoomMode === 'auto' ? '自适应' : '点此恢复自适应'}
                >
                  {Math.round(previewScale * 100)}%
                </button>
                <button
                  type="button"
                  className="resume-zoom-btn"
                  onClick={() => bumpZoom(PREVIEW_ZOOM_STEP)}
                  disabled={previewScale >= PREVIEW_ZOOM_MAX - 1e-6}
                  aria-label="放大"
                  title="放大"
                >
                  <Plus size={12} weight="bold" />
                </button>
              </span>
            </p>
          </div>
          {previewHtml ? (
            <ResumeFitPreview
              html={previewHtml}
              scale={previewScale}
              onFitScaleChange={setFitScale}
            />
          ) : (
            <div className="resume-canvas">
              <div className="resume-empty">
                <p>勾选简历筒并生成后，这里显示对应门面</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </PageLayout>
  );
}

const PREVIEW_ZOOM_MIN = 0.25;
const PREVIEW_ZOOM_MAX = 2;
const PREVIEW_ZOOM_STEP = 0.1;

function clampPreviewScale(value: number) {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, Math.round(value * 100) / 100));
}

/**
 * 工作台预览：父级 transform 缩放 A4。
 * scale 由外部控制（默认=适应窗口算出来的 fitScale，也可手动加减）。
 */
function ResumeFitPreview({
  html,
  scale,
  onFitScaleChange
}: {
  html: string;
  scale: number;
  onFitScaleChange?: (fitScale: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onFitScaleChangeRef = useRef(onFitScaleChange);
  onFitScaleChangeRef.current = onFitScaleChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const update = () => {
      const pad = 16;
      const availableW = Math.max(host.clientWidth - pad, 40);
      const availableH = Math.max(host.clientHeight - pad, 40);
      const next = Math.min(availableW / RESUME_A4_WIDTH_PX, availableH / RESUME_A4_HEIGHT_PX, 1);
      const safe = Number.isFinite(next) && next > 0 ? next : 1;
      onFitScaleChangeRef.current?.(safe);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, [html]);

  const shellW = Math.round(RESUME_A4_WIDTH_PX * scale);
  const shellH = Math.round(RESUME_A4_HEIGHT_PX * scale);

  return (
    <div className="resume-canvas resume-canvas-fit" ref={hostRef}>
      <div className="resume-scale-center">
        <div className="resume-scale-shell" style={{ width: shellW, height: shellH }}>
          <iframe
            className="resume-preview-frame resume-preview-scaled"
            title="简历模板预览"
            srcDoc={html}
            scrolling="no"
            style={{
              width: RESUME_A4_WIDTH_PX,
              height: RESUME_A4_HEIGHT_PX,
              transform: `scale(${scale})`,
              transformOrigin: 'top left'
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** 门面内可改：只动内容，右边预览同步更新 */
function ContentEditor({
  draft,
  onTitleChange,
  onSectionChange
}: {
  draft: ResumeDraft;
  onTitleChange: (title: string) => void;
  onSectionChange: (index: number, patch: Partial<ResumeDraftSection>) => void;
}) {
  const sections = draft.sections ?? [];

  return (
    <div className="resume-content-editor">
      <p className="resume-content-tip muted small">改左侧文字 → 右侧模板立刻更新</p>
      <div className="resume-content-fields">
        <label className="resume-field">
          <span>页眉标题</span>
          <input value={draft.title} onChange={(event) => onTitleChange(event.target.value)} />
        </label>
        {sections.map((section, index) => (
          <div className="resume-section-edit" key={`${section.title}-${index}`}>
            <label className="resume-field">
              <span>章节标题</span>
              <input
                value={section.title}
                onChange={(event) => onSectionChange(index, { title: event.target.value })}
              />
            </label>
            {section.kind === 'paragraph' && (
              <label className="resume-field">
                <span>正文</span>
                <textarea
                  rows={4}
                  value={section.content ?? ''}
                  onChange={(event) => onSectionChange(index, { content: event.target.value })}
                />
              </label>
            )}
            {(section.kind === 'list' || section.kind === 'tags') && (
              <label className="resume-field">
                <span>{section.kind === 'tags' ? '标签（每行一个）' : '要点（每行一条）'}</span>
                <textarea
                  rows={5}
                  value={(section.kind === 'tags' ? section.tags : section.bullets)?.join('\n') ?? ''}
                  onChange={(event) => {
                    const lines = event.target.value.split('\n');
                    if (section.kind === 'tags') onSectionChange(index, { tags: lines });
                    else onSectionChange(index, { bullets: lines });
                  }}
                />
              </label>
            )}
            {section.kind === 'experience' && (
              <label className="resume-field">
                <span>经历（块之间空一行；首行可用「标题 | 时间」）</span>
                <textarea
                  rows={6}
                  value={experienceToText(section)}
                  onChange={(event) => onSectionChange(index, experienceFromText(event.target.value))}
                />
              </label>
            )}
          </div>
        ))}
        {!sections.length && <p className="muted small">暂无章节，请先生成简历。</p>}
      </div>
    </div>
  );
}

function BucketPanel({
  tubes,
  selectedIds,
  focusJobId,
  activeTubeId,
  collapsed,
  drafts,
  onToggleCollapse,
  onSelectAll,
  onToggleJob,
  onSendTube,
  onFocusJob,
  onFocusTube
}: {
  tubes: ResumeTube[];
  selectedIds: Set<string>;
  focusJobId: string;
  activeTubeId: string;
  collapsed: Record<string, boolean>;
  drafts: Record<string, ResumeDraft | undefined>;
  onToggleCollapse: (tubeId: string) => void;
  onSelectAll: (tube: ResumeTube, checked: boolean) => void;
  onToggleJob: (jobId: string) => void;
  onSendTube: (tube: ResumeTube) => void;
  onFocusJob: (jobId: string, tubeId: string) => void;
  onFocusTube: (tubeId: string) => void;
}) {
  const totalJobs = tubes.reduce((sum, tube) => sum + tube.items.length, 0);
  const selectedJobs = [...selectedIds].length;

  return (
    <aside className="surface resume-targets resume-tubes">
      <div className="surface-title">
        <h2>简历筒</h2>
        <small className="muted">{selectedJobs}/{totalJobs}</small>
      </div>
      <div className="resume-tube-list">
        {tubes.map((tube) => {
          const collapsedNow = Boolean(collapsed[tube.id]);
          const selectedInTube = tube.items.filter((item) => selectedIds.has(item.job.id)).length;
          const allSelected = selectedInTube === tube.items.length && tube.items.length > 0;
          const hasDraft = Boolean(drafts[tube.bucket.id]);
          const isActive = tube.id === activeTubeId;

          return (
            <div key={tube.id} className={`resume-tube ${isActive ? 'is-active' : ''}`}>
              <div className="resume-tube-head">
                <button
                  type="button"
                  className="resume-tube-toggle"
                  onClick={() => onToggleCollapse(tube.id)}
                  aria-label={collapsedNow ? '展开' : '折叠'}
                >
                  {collapsedNow ? <CaretRight size={14} /> : <CaretDown size={14} />}
                </button>
                <button type="button" className="resume-tube-title" onClick={() => onFocusTube(tube.id)}>
                  <strong>{tube.title}</strong>
                  <small>
                    {tube.kind === 'custom' ? '重点定制' : '可共用'} · {tube.items.length} 岗
                    {hasDraft ? ' · 已生成' : ''}
                  </small>
                </button>
                <div className="resume-tube-actions">
                  <button
                    type="button"
                    className="resume-tube-send"
                    disabled={selectedInTube === 0}
                    onClick={() => onSendTube(tube)}
                    title={
                      selectedInTube > 0
                        ? `打开本筒已选 ${selectedInTube} 个岗位`
                        : '请先勾选本筒岗位'
                    }
                    aria-label={`发送简历：打开本筒已选 ${selectedInTube} 个岗位`}
                  >
                    <PaperPlaneTilt size={14} weight="fill" />
                  </button>
                  <label className="resume-tube-all" title="全选本筒">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(event) => onSelectAll(tube, event.target.checked)}
                    />
                    <span>全选</span>
                  </label>
                </div>
              </div>
              {!collapsedNow && (
                <div className="resume-tube-jobs">
                  {tube.items.map((item) => {
                    const checked = selectedIds.has(item.job.id);
                    const focused = item.job.id === focusJobId;
                    return (
                      <div
                        key={item.job.id}
                        className={`resume-target-row ${focused ? 'is-focused' : ''} ${checked ? 'is-checked' : ''}`}
                      >
                        <label className="resume-target-check">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleJob(item.job.id)}
                            aria-label={`选择 ${item.job.title}`}
                          />
                        </label>
                        <button
                          type="button"
                          className="resume-target-main"
                          onClick={() => onFocusJob(item.job.id, tube.id)}
                        >
                          <strong>{item.job.title}</strong>
                          <small>{item.job.company}</small>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function ComparePanel({ target, embedded = false }: { target?: TargetJob; embedded?: boolean }) {
  if (!target) {
    return (
      <div className={`resume-compare ${embedded ? 'is-embedded' : ''}`}>
        <div className="pane-empty"><span>点左侧岗位查看 JD</span></div>
      </div>
    );
  }

  const { job, analysis, strategy } = target;
  const percent = analysisScoreToPercent(analysis.scoreOverall);
  const isDemo = analysis.provider === 'demo' || analysis.model === 'demo';
  const description = formatDescription(job.description);

  return (
    <div className={`resume-compare ${embedded ? 'is-embedded' : ''}`}>
      <div className="resume-compare-scroll">
        <div className="resume-compare-head">
          <div className="resume-compare-head-row">
            <h3>{job.title}</h3>
            <StrategyPill strategy={strategy?.strategy} recommendation={analysis.recommendation} />
          </div>
          <p>{job.company} · {[job.city, job.district].filter(Boolean).join(' · ')}</p>
          <div className="resume-compare-stats">
            <span>{job.salary || '薪资未注明'}</span>
            <span>{job.experience || '经验未注明'}</span>
            {isDemo ? (
              <span className="status-pill status-warning">非真实分析</span>
            ) : percent != null ? (
              <span className="status-pill status-consider">{percent}%</span>
            ) : null}
          </div>
        </div>

        {analysis.summary && (
          <section className="resume-compare-block">
            <strong>分析摘要</strong>
            <p>{analysis.summary}</p>
          </section>
        )}

        <section className="resume-compare-block">
          <strong><CheckCircle size={14} />匹配点</strong>
          <div className="tag-list">
            {[...analysis.matchedSkills, ...analysis.strengths].filter(Boolean).slice(0, 10).map((item) => (
              <span key={item}>{item}</span>
            ))}
            {![...analysis.matchedSkills, ...analysis.strengths].length && <span className="muted small">暂无</span>}
          </div>
        </section>

        <section className="resume-compare-block">
          <strong><WarningCircle size={14} />建议写入 / 缺口</strong>
          <div className="tag-list">
            {[...analysis.missingSkills, ...analysis.softGaps].filter(Boolean).slice(0, 10).map((item) => (
              <span key={item}>{item}</span>
            ))}
            {![...analysis.missingSkills, ...analysis.softGaps].length && (
              <span className="muted small">暂无明确缺口</span>
            )}
          </div>
        </section>

        {job.skills.length > 0 && (
          <section className="resume-compare-block">
            <strong>JD 技能</strong>
            <div className="tag-list">
              {job.skills.slice(0, 12).map((skill) => <span key={skill}>{skill}</span>)}
            </div>
          </section>
        )}

        <section className="resume-compare-block">
          <strong>职位描述</strong>
          <p className="resume-compare-jd">{description || '暂无描述'}</p>
        </section>

        {strategy?.reason && (
          <section className="resume-compare-block">
            <strong>策略说明</strong>
            <p>{strategy.reason}</p>
          </section>
        )}

        {job.url && job.url !== '#' && (
          <a className="table-link resume-compare-link" href={job.url} target="_blank" rel="noreferrer">
            打开原职位
          </a>
        )}
      </div>
    </div>
  );
}

function StrategyPill({
  strategy,
  recommendation
}: {
  strategy?: ResumeStrategy['strategy'];
  recommendation?: JobAnalysis['recommendation'];
}) {
  if (strategy === 'batch') return <span className="status-pill status-apply">可共用</span>;
  if (strategy === 'custom') return <span className="status-pill status-consider">建议定制</span>;
  if (strategy === 'skip' || recommendation === 'skip') return <span className="status-pill status-muted">不建议</span>;
  if (recommendation === 'apply') return <span className="status-pill status-apply">建议投</span>;
  if (recommendation === 'consider') return <span className="status-pill status-consider">可考虑</span>;
  return <span className="status-pill status-muted">待策略</span>;
}

function isOpenableJobUrl(url?: string): boolean {
  if (!url || url === '#') return false;
  return /^https?:\/\//i.test(url.trim());
}

async function openJobUrls(urls: string[]) {
  const unique = [...new Set(urls.map((url) => url.trim()).filter(Boolean))];
  if (!unique.length) return;

  const tabsApi = typeof chrome !== 'undefined' ? chrome.tabs : undefined;
  const windowsApi = typeof chrome !== 'undefined' ? chrome.windows : undefined;

  // 工作台是 popup 窗：岗位要开到 normal 浏览器窗，并 focus 到前台
  if (tabsApi?.create && windowsApi?.getAll && windowsApi?.update) {
    const normalWindows = await windowsApi.getAll({ windowTypes: ['normal'] });
    let targetWindowId = normalWindows.find((item) => item.id !== undefined)?.id;

    if (targetWindowId === undefined && windowsApi.create) {
      const created = await windowsApi.create({
        url: unique[0],
        type: 'normal',
        focused: true
      });
      if (created?.id === undefined) {
        for (const url of unique) window.open(url, '_blank', 'noopener,noreferrer');
        return;
      }
      targetWindowId = created.id;
      for (let index = 1; index < unique.length; index += 1) {
        await tabsApi.create({
          url: unique[index],
          windowId: targetWindowId,
          active: false
        });
      }
    } else if (targetWindowId !== undefined) {
      for (let index = 0; index < unique.length; index += 1) {
        await tabsApi.create({
          url: unique[index],
          windowId: targetWindowId,
          active: index === 0
        });
      }
    }

    if (targetWindowId !== undefined) {
      const target = await windowsApi.get(targetWindowId);
      const patch: chrome.windows.UpdateInfo = { focused: true, drawAttention: true };
      if (target.state === 'minimized') {
        patch.state = 'normal';
      }
      await windowsApi.update(targetWindowId, patch);
    }
    return;
  }

  for (const url of unique) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function EmptyResume({ hasJobs, hasAnalyses }: { hasJobs: boolean; hasAnalyses: boolean }) {
  let tip = '先在职位分析里完成分析，再回来准备简历。';
  if (!hasJobs) tip = '还没有采集职位。先去数据采集页收集岗位。';
  else if (!hasAnalyses) tip = '职位还没分析。先在职位分析页完成分析（需可用的 API）。';

  return (
    <PageLayout title="简历工作台" className="resume-page">
      <div className="empty-state">
        <Circle size={28} />
        <p>{tip}</p>
        <span className="status-pill status-muted">暂无可用目标岗位</span>
      </div>
    </PageLayout>
  );
}

function experienceToText(section: ResumeDraftSection): string {
  if (!section.items?.length) {
    return (section.bullets ?? []).join('\n');
  }
  return section.items
    .map((item) => {
      const head = [item.title, item.subtitle].filter(Boolean).join(' | ');
      const lines = [
        head,
        item.text,
        ...(item.bullets ?? []).map((bullet) => (bullet.startsWith('-') ? bullet : `- ${bullet}`))
      ].filter(Boolean);
      return lines.join('\n');
    })
    .join('\n\n');
}

function experienceFromText(value: string): Partial<ResumeDraftSection> {
  const blocks = value.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  if (!blocks.length) {
    return { kind: 'experience', items: [], bullets: [] };
  }

  const items = blocks.map((block) => {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    const head = lines[0] ?? '';
    const [title, subtitle] = head.split('|').map((part) => part.trim());
    const rest = lines.slice(1);
    const bullets = rest
      .filter((line) => line.startsWith('-') || line.startsWith('•'))
      .map((line) => line.replace(/^[-•]\s*/, ''));
    const textLines = rest.filter((line) => !line.startsWith('-') && !line.startsWith('•'));
    return {
      title: title || head,
      subtitle: subtitle || undefined,
      text: textLines.join(' ') || undefined,
      bullets: bullets.length ? bullets : undefined
    };
  });

  return { kind: 'experience', items };
}

function buildTargetJobs(data: WorkbenchData, plan: ResumePlan): TargetJob[] {
  const strategyByJob = new Map(plan.strategies.map((item) => [item.jobId, item]));
  const bucketById = new Map(plan.buckets.map((item) => [item.id, item]));
  const items: TargetJob[] = [];

  for (const job of data.jobs) {
    const analysis = data.analyses[job.id];
    if (!analysis || analysis.recommendation === 'skip') continue;
    const strategy = strategyByJob.get(job.id);
    if (strategy?.strategy === 'skip') continue;
    const bucket = strategy?.bucketId ? bucketById.get(strategy.bucketId) : undefined;
    items.push({ job, analysis, strategy, bucket });
  }

  return items.sort((left, right) => {
    const scoreDiff = (right.analysis.scoreOverall ?? 0) - (left.analysis.scoreOverall ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    return left.job.title.localeCompare(right.job.title, 'zh-CN');
  });
}

/**
 * 简历筒：
 * - shared：AI 认为可共用同一份简历
 * - custom：重点定制，一岗一筒（本地独立草稿；生成时仍请求所属 api 桶）
 */
function buildResumeTubes(plan: ResumePlan, targets: TargetJob[]): ResumeTube[] {
  const byJobId = new Map(targets.map((item) => [item.job.id, item]));
  const customItems = targets.filter((item) => item.strategy?.strategy === 'custom');
  const customJobIds = new Set(customItems.map((item) => item.job.id));
  const tubes: ResumeTube[] = [];

  for (const bucket of plan.buckets) {
    const items = bucket.jobIds
      .map((id) => byJobId.get(id))
      .filter((item): item is TargetJob => Boolean(item))
      .filter((item) => !customJobIds.has(item.job.id));
    if (!items.length) continue;
    tubes.push({
      id: `shared:${bucket.id}`,
      kind: 'shared',
      title: bucket.name,
      angle: bucket.resumeAngle,
      bucket,
      apiBucketId: bucket.id,
      items
    });
  }

  for (const item of customItems) {
    const sourceBucket = item.bucket ?? plan.buckets.find((candidate) => candidate.jobIds.includes(item.job.id));
    if (!sourceBucket) continue;
    tubes.push({
      id: `custom:${item.job.id}`,
      kind: 'custom',
      title: item.job.title,
      angle: item.strategy?.suggestedResumeAngle || item.strategy?.reason || '建议单独包装',
      apiBucketId: sourceBucket.id,
      bucket: {
        ...sourceBucket,
        id: `custom-job:${item.job.id}`,
        name: item.job.title,
        jobIds: [item.job.id],
        resumeAngle: item.strategy?.suggestedResumeAngle || sourceBucket.resumeAngle
      },
      items: [item]
    });
  }

  return tubes;
}

function formatDescription(description?: string) {
  if (!description) return '';
  return description
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&lt;br\s*\/?&gt;/gi, '\n')
    .trim();
}

function createDemoDraft(data: WorkbenchData, bucket: ResumeBucket, targetJobIds: string[]): ResumeDraft {
  const profile = data.profile;
  const sections: ResumeDraftSection[] = [];
  if (profile.resumeSummary) {
    sections.push({ title: '职业简介', kind: 'paragraph', content: profile.resumeSummary });
  }
  if (profile.workExperiences.length) {
    sections.push({
      title: '核心经历',
      kind: 'experience',
      items: profile.workExperiences.map((title) => ({ title, bullets: ['参与相关业务推进与跨团队协作'] }))
    });
  }
  if (profile.projectExperiences.length) {
    sections.push({
      title: '项目成果',
      kind: 'experience',
      items: profile.projectExperiences.map((title) => ({ title, bullets: ['完成方案设计与落地交付'] }))
    });
  }
  if (profile.skills.length) {
    sections.push({ title: '技能关键词', kind: 'tags', tags: profile.skills });
  }
  if (profile.educationExperiences.length) {
    sections.push({ title: '教育背景', kind: 'list', bullets: profile.educationExperiences });
  }

  return {
    id: `draft:${bucket.id}`,
    profileId: profile.id,
    bucketId: bucket.id,
    title: profile.targetRoles[0] || bucket.roleFamily || '求职者',
    sections,
    summary: profile.resumeSummary,
    skillGroups: [{ category: '核心技能', items: profile.skills }],
    workExperiences: profile.workExperiences.map((title) => ({ title, bullets: [] })),
    projectExperiences: profile.projectExperiences.map((title) => ({ title, bullets: [] })),
    educationExperiences: profile.educationExperiences,
    targetJobs: targetJobIds.length ? targetJobIds : bucket.jobIds,
    keywords: bucket.sharedKeywords,
    generatedAt: new Date().toISOString(),
    provider: 'demo',
    model: 'demo',
    promptVersion: 'workbench-demo'
  };
}
