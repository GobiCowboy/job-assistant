import { CheckCircle, Circle, MagicWand, PencilSimple } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import type { CandidateProfile, CandidateProfileDraft, CandidateProfileModulePatch, ProfileModuleId } from '../../shared/models/job';
import { getProfileCompletion, getProfileModulePatch, getProfileModuleProgress, PROFILE_MODULES } from '../../profile';
import { enhanceProfileModule, saveCandidateProfile } from '../services/runtime';

interface Props {
  profile: CandidateProfile;
  onSaved: (profile: CandidateProfile) => void;
}

export function ProfilePage({ profile, onSaved }: Props) {
  const [local, setLocal] = useState(profile);
  const [selected, setSelected] = useState<ProfileModuleId>('projects');
  const [polished, setPolished] = useState('');
  const [busy, setBusy] = useState(false);
  const progress = useMemo(() => getProfileModuleProgress(local), [local]);
  const completion = getProfileCompletion(local);
  const module = PROFILE_MODULES.find((item) => item.id === selected)!;
  const sourceText = moduleText(local, selected);
  const nextIncomplete = progress.find((item) => item.status !== 'completed');

  const save = async () => {
    const saved = await saveCandidateProfile(toDraft(local));
    setLocal(saved);
    onSaved(saved);
  };

  const polish = async () => {
    if (!sourceText.trim()) return;
    setBusy(true);
    try {
      setPolished(patchText(await enhanceProfileModule(selected, sourceText)));
    } finally {
      setBusy(false);
    }
  };

  const updateSource = (text: string) => setLocal((current) => ({ ...current, ...textPatch(selected, text) }));
  const adopt = () => {
    updateSource(polished);
    setPolished('');
  };

  return (
    <div className="workbench-page profile-page">
      <header className="page-header">
        <div><p className="eyebrow">分模块填写 · AI 只处理当前模块</p><h1>个人画像</h1><p>{nextIncomplete ? `下一项：${PROFILE_MODULES.find((item) => item.id === nextIncomplete.id)?.label}` : '六个模块均已完成，可以继续优化表达。'}</p></div>
        <div className="page-actions"><span className="completion-chip">{completion.completed}/{completion.total} 已完成</span><button className="button button-primary" onClick={() => void save()}><CheckCircle size={16} />保存画像</button></div>
      </header>

      <div className="profile-progress"><span style={{ width: `${completion.percentage}%` }} /></div>

      <div className="profile-layout">
        <aside className="surface profile-modules">
          <div className="surface-title"><div><h2>画像模块</h2><p className="muted small">点击切换当前步骤</p></div></div>
          <div className="module-list">{progress.map((item) => {
            const definition = PROFILE_MODULES.find((candidate) => candidate.id === item.id)!;
            return <button key={item.id} className={`module-row ${selected === item.id ? 'is-selected' : ''}`} onClick={() => { setSelected(item.id); setPolished(''); }}><span className={`module-check is-${item.status}`}>{item.status === 'completed' ? <CheckCircle size={20} weight="fill" /> : item.status === 'in_progress' ? <PencilSimple size={17} /> : <Circle size={20} />}</span><span><strong>{definition.label}</strong><small>{statusLabel(item.status)}</small></span><em>{item.completedFields}/{item.requiredFields}</em></button>;
          })}</div>
        </aside>

        <section className="surface profile-editor">
          <div className="surface-title"><div><h2>{module.label}</h2><p className="muted small">{module.helper}</p></div><span className="editor-status"><Circle size={9} weight="fill" />状态自动更新</span></div>
          <div className="profile-compare">
            <div className="profile-pane source-pane">
              <div className="pane-heading"><div><span>01</span><strong>原始事实</strong></div><small>只填写真实经历和成果</small></div>
              <ProfileFields moduleId={selected} profile={local} text={sourceText} onTextChange={updateSource} onProfileChange={(patch) => setLocal((current) => ({ ...current, ...patch }))} />
              <button className="button button-primary pane-action" disabled={busy || !sourceText.trim()} onClick={() => void polish()}><MagicWand size={16} />{busy ? '正在润色…' : 'AI 润色当前模块'}</button>
            </div>
            <div className="profile-pane polish-pane">
              <div className="pane-heading"><div><span>02</span><strong>润色结果</strong></div><small>确认后再采用</small></div>
              {polished ? <div className="polished-copy"><p>{polished}</p></div> : <div className="pane-empty"><MagicWand size={22} /><span>润色结果会显示在这里</span><small>AI 不会补造时间、公司或成果数字</small></div>}
              <button className="button pane-action" disabled={!polished} onClick={adopt}>采用润色结果</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function ProfileFields({ moduleId, profile, text, onTextChange, onProfileChange }: { moduleId: ProfileModuleId; profile: CandidateProfile; text: string; onTextChange: (text: string) => void; onProfileChange: (patch: Partial<CandidateProfile>) => void }) {
  if (moduleId === 'personal') {
    return <div className="field-grid compact-fields"><Field label="姓名" value={profile.name ?? ''} onChange={(name) => onProfileChange({ name })} /><Field label="手机" value={profile.phone ?? ''} onChange={(phone) => onProfileChange({ phone })} /><Field label="邮箱" value={profile.email ?? ''} onChange={(email) => onProfileChange({ email })} /><Field label="所在城市" value={profile.currentCity ?? ''} onChange={(currentCity) => onProfileChange({ currentCity })} /></div>;
  }
  if (moduleId === 'projects') {
    return <ProjectFields text={text} onChange={onTextChange} />;
  }
  return <label className="editor-field"><span>模块内容</span><textarea value={text} onChange={(event) => onTextChange(event.target.value)} placeholder={placeholderFor(moduleId)} /></label>;
}

function ProjectFields({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const project = parseProject(text);
  const update = (patch: Partial<typeof project>) => onChange(formatProject({ ...project, ...patch }));
  return <div className="project-fields"><div className="project-field-grid"><Field label="项目名称" value={project.name} onChange={(name) => update({ name })} /><Field label="项目时间" value={project.period} onChange={(period) => update({ period })} /><Field label="担任角色" value={project.role} onChange={(role) => update({ role })} /></div><label className="editor-field"><span>职责、行动与成果</span><textarea value={project.details} onChange={(event) => update({ details: event.target.value })} placeholder="每行填写一条真实事实，优先写清行动、结果和可验证数字" /></label></div>;
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label><span>{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

function parseProject(text: string) {
  const [heading = '', ...details] = text.split('\n');
  const [name = '', period = '', role = ''] = heading.split('｜').map((value) => value.trim());
  return { name, period, role, details: details.join('\n') };
}

function formatProject(project: ReturnType<typeof parseProject>) {
  return [[project.name, project.period, project.role].filter(Boolean).join('｜'), project.details.trim()].filter(Boolean).join('\n');
}

function moduleText(profile: CandidateProfile, id: ProfileModuleId) {
  const patch = getProfileModulePatch(profile, id);
  return [patch.name, patch.phone, patch.email, patch.currentCity, patch.workExperiences?.join('\n'), patch.projectExperiences?.join('\n'), patch.educationExperiences?.join('\n'), patch.skills?.join('\n'), patch.strengths?.join('\n'), patch.resumeSummary].filter(Boolean).join('\n');
}

function textPatch(id: ProfileModuleId, text: string): CandidateProfileModulePatch {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  if (id === 'work') return { workExperiences: lines };
  if (id === 'projects') return { projectExperiences: lines };
  if (id === 'education') return { educationExperiences: lines };
  if (id === 'skills') return { skills: lines.slice(0, Math.ceil(lines.length / 2)), strengths: lines.slice(Math.ceil(lines.length / 2)) };
  if (id === 'summary') return { resumeSummary: text.trim() };
  return {};
}

function patchText(patch: CandidateProfileModulePatch) { return Object.values(patch).flatMap((value) => Array.isArray(value) ? value : value ? [value] : []).join('\n'); }
function toDraft(profile: CandidateProfile): CandidateProfileDraft { const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = profile; return draft; }
function statusLabel(status: 'pending' | 'in_progress' | 'completed') { return status === 'completed' ? '已完成' : status === 'in_progress' ? '填写中' : '待补充'; }
function placeholderFor(id: ProfileModuleId) { return id === 'projects' ? '项目名称｜时间｜你的角色\n负责什么、解决什么问题\n最终成果与可验证数字' : id === 'work' ? '公司｜职位｜时间\n主要职责与量化成果' : id === 'skills' ? '每行填写一项技能或优势' : '每行填写一条真实信息'; }
