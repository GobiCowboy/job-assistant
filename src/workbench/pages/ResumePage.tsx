import { ArrowClockwise, ArrowCounterClockwise, DownloadSimple, ListBullets, ListNumbers, MagicWand, TextB, TextH, TextItalic } from '@phosphor-icons/react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ResumeDocument, ResumeDraft, RichTextNode } from '../../shared/models/job';
import { MESSAGE_TYPE } from '../../shared/types/messages';
import { applyResumeDocumentToDraft, createResumeDocumentFromDraft, touchResumeDocument } from '../../resume/document';
import { buildResumeHtmlDocument, buildResumePlan, getDefaultResumeTemplateId, type ResumeBucket } from '../../resume';
import { PageLayout } from '../components/PageLayout';
import { runMessage, saveDocument, saveDrafts } from '../services/runtime';
import type { WorkbenchData } from '../types';

interface Props { data: WorkbenchData; onUpdate: (patch: Partial<WorkbenchData>) => void; }

export function ResumePage({ data, onUpdate }: Props) {
  const plan = useMemo(() => buildResumePlan(data.jobs, data.analyses, data.profile), [data.jobs, data.analyses, data.profile]);
  const bucket = plan.buckets[0];
  const initialDraft = bucket ? data.resumeDrafts[bucket.id] : undefined;
  const [draft, setDraft] = useState(initialDraft);
  const [document, setDocument] = useState<ResumeDocument | undefined>(() => bucket && initialDraft ? data.resumeDocuments[bucket.id] ?? createResumeDocumentFromDraft(initialDraft, getDefaultResumeTemplateId()) : undefined);
  const [busy, setBusy] = useState(false);

  if (!bucket) return <EmptyResume />;
  return <ResumeWorkspace data={data} bucket={bucket} draft={draft} document={document} busy={busy} onBusy={setBusy} onDraft={setDraft} onDocument={setDocument} onUpdate={onUpdate} />;
}

interface WorkspaceProps extends Props {
  bucket: ResumeBucket;
  draft?: ResumeDraft;
  document?: ResumeDocument;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onDraft: (draft: ResumeDraft) => void;
  onDocument: (document: ResumeDocument) => void;
}

function ResumeWorkspace({ data, bucket, draft, document, busy, onBusy, onDraft, onDocument, onUpdate }: WorkspaceProps) {
  const documentRef = useRef(document);
  useEffect(() => { documentRef.current = document; }, [document]);

  const editor = useEditor({
    extensions: [StarterKit],
    content: document?.content,
    editorProps: { attributes: { class: 'resume-editor-content' } },
    onUpdate: ({ editor: instance }) => {
      const current = documentRef.current;
      if (!current) return;
      const next = touchResumeDocument(current, instance.getJSON() as RichTextNode);
      documentRef.current = next;
      onDocument(next);
      void saveDocument(next);
    }
  });

  useEffect(() => {
    if (document && editor && JSON.stringify(editor.getJSON()) !== JSON.stringify(document.content)) {
      editor.commands.setContent(document.content);
    }
  }, [document, editor]);

  const generate = async () => {
    if (document && !window.confirm('重新生成会替换当前工作稿，是否继续？')) return;
    onBusy(true);
    try {
      let nextDraft: ResumeDraft;
      try {
        const response = await runMessage({ type: MESSAGE_TYPE.GENERATE_RESUME_DRAFT, bucketId: bucket.id, templateId: getDefaultResumeTemplateId() });
        nextDraft = 'draft' in response ? response.draft : createDemoDraft(data, bucket);
      } catch {
        nextDraft = createDemoDraft(data, bucket);
      }
      const nextDocument = createResumeDocumentFromDraft(nextDraft, getDefaultResumeTemplateId());
      documentRef.current = nextDocument;
      onDraft(nextDraft);
      onDocument(nextDocument);
      onUpdate({ resumeDrafts: { ...data.resumeDrafts, [bucket.id]: nextDraft }, resumeDocuments: { ...data.resumeDocuments, [bucket.id]: nextDocument } });
      await saveDrafts({ ...data.resumeDrafts, [bucket.id]: nextDraft });
      await saveDocument(nextDocument);
    } finally {
      onBusy(false);
    }
  };

  const restore = () => {
    if (!draft || !window.confirm('恢复 AI 初稿会丢弃当前编辑内容，是否继续？')) return;
    const next = createResumeDocumentFromDraft(draft, document?.templateId ?? getDefaultResumeTemplateId());
    documentRef.current = next;
    onDocument(next);
    void saveDocument(next);
  };

  const exportHtml = () => {
    if (!draft) return;
    const currentDraft = document ? applyResumeDocumentToDraft(document, draft) : draft;
    const html = buildResumeHtmlDocument(bucket, data.jobs, data.profile, currentDraft, { templateId: getDefaultResumeTemplateId() });
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <PageLayout
      title="简历工作台"
      className="resume-page"
      actions={(
        <>
          <button className="button" disabled={!draft} onClick={exportHtml}><DownloadSimple size={16} />导出 HTML</button>
          <button className="button button-primary" disabled={busy} onClick={() => void generate()}>
            <MagicWand size={16} />{busy ? '生成中…' : document ? '重新生成' : '生成简历'}
          </button>
        </>
      )}
    >
      <div className="resume-workbench">
        <ResumeContext bucket={bucket} draft={draft} />
        <section className="resume-stage">
          <div className="resume-stage-head">
            <div>
              <strong>{document?.title ?? '未命名简历'}</strong>
              <span>{document ? '自动保存' : '等待生成'}</span>
            </div>
            {editor && document && <Toolbar editor={editor} onRestore={restore} />}
          </div>
          <div className="resume-canvas">
            {editor && document
              ? <div className="resume-paper"><EditorContent editor={editor} /></div>
              : (
                <div className="resume-empty">
                  <MagicWand size={28} />
                  <h2>生成第一版简历</h2>
                  <button className="button button-primary" onClick={() => void generate()}>生成简历</button>
                </div>
              )}
          </div>
        </section>
        <ResumeInspector draft={draft} bucket={bucket} />
      </div>
    </PageLayout>
  );
}

function Toolbar({ editor, onRestore }: { editor: Editor; onRestore: () => void }) {
  return <div className="editor-toolbar"><button onClick={() => editor.chain().focus().undo().run()} aria-label="撤销"><ArrowCounterClockwise size={16} /></button><button onClick={() => editor.chain().focus().redo().run()} aria-label="重做"><ArrowClockwise size={16} /></button><i /><button className={editor.isActive('bold') ? 'is-active' : ''} onClick={() => editor.chain().focus().toggleBold().run()} aria-label="加粗"><TextB size={16} /></button><button className={editor.isActive('italic') ? 'is-active' : ''} onClick={() => editor.chain().focus().toggleItalic().run()} aria-label="斜体"><TextItalic size={16} /></button><button onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} aria-label="二级标题"><TextH size={16} /></button><button onClick={() => editor.chain().focus().toggleBulletList().run()} aria-label="项目符号"><ListBullets size={16} /></button><button onClick={() => editor.chain().focus().toggleOrderedList().run()} aria-label="编号列表"><ListNumbers size={16} /></button><i /><button onClick={onRestore} aria-label="恢复 AI 初稿"><ArrowCounterClockwise size={16} /></button></div>;
}

function ResumeContext({ bucket, draft }: { bucket: ResumeBucket; draft?: ResumeDraft }) {
  return (
    <aside className="surface resume-context">
      <div className="surface-title"><h2>当前版本</h2></div>
      <button className="resume-version is-active" type="button">
        <strong>{bucket.name}</strong>
        <small>{bucket.jobIds.length} 个目标职位</small>
      </button>
      <div className="resume-context-block"><span>简历角度</span><p>{bucket.resumeAngle}</p></div>
      <div className="resume-context-block"><span>生成状态</span><p>{draft ? '工作稿已生成' : '等待生成'}</p></div>
    </aside>
  );
}

function ResumeInspector({ draft, bucket }: { draft?: ResumeDraft; bucket: ResumeBucket }) {
  const sectionLabels = { paragraph: '正文', list: '列表', experience: '经历', tags: '技能标签' };
  return (
    <aside className="surface resume-side">
      <div className="surface-title"><h2>简历结构</h2></div>
      <div className="resume-side-scroll">
        {(draft?.sections ?? []).map((section) => (
          <div className="resume-section-row" key={section.title}>
            <span>{section.title}</span>
            <small>{sectionLabels[section.kind]}</small>
          </div>
        ))}
        {!draft && <div className="pane-empty"><span>生成后显示章节</span></div>}
        <div className="resume-keywords">
          <strong>目标关键词</strong>
          <div className="tag-list">{bucket.sharedKeywords.slice(0, 8).map((keyword) => <span key={keyword}>{keyword}</span>)}</div>
        </div>
      </div>
    </aside>
  );
}

function EmptyResume() {
  return (
    <PageLayout title="简历工作台" className="resume-page">
      <div className="empty-state">
        <span className="status-pill status-muted">暂无可用简历分组</span>
      </div>
    </PageLayout>
  );
}

function createDemoDraft(data: WorkbenchData, bucket: ResumeBucket): ResumeDraft {
  const profile = data.profile;
  const sections: NonNullable<ResumeDraft['sections']> = [];
  if (profile.resumeSummary) sections.push({ title: '个人总结', kind: 'paragraph', content: profile.resumeSummary });
  if (profile.skills.length) sections.push({ title: '专业技能', kind: 'list', bullets: profile.skills });
  if (profile.workExperiences.length) sections.push({ title: '工作经历', kind: 'list', bullets: profile.workExperiences });
  if (profile.projectExperiences.length) sections.push({ title: '项目经历', kind: 'list', bullets: profile.projectExperiences });
  if (profile.educationExperiences.length) sections.push({ title: '教育背景', kind: 'list', bullets: profile.educationExperiences });
  return { id: `draft:${bucket.id}`, profileId: profile.id, bucketId: bucket.id, title: `${profile.name ?? '候选人'} · ${bucket.name}`, sections, summary: profile.resumeSummary, skillGroups: [{ category: '核心技能', items: profile.skills }], workExperiences: profile.workExperiences.map((title) => ({ title, bullets: [] })), projectExperiences: profile.projectExperiences.map((title) => ({ title, bullets: [] })), educationExperiences: profile.educationExperiences, targetJobs: bucket.jobIds, keywords: bucket.sharedKeywords, generatedAt: new Date().toISOString(), provider: 'demo', model: 'demo', promptVersion: 'workbench-demo' };
}
