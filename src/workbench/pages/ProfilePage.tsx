import { CheckCircle, Circle, ImageSquare, MagicWand, PencilSimple, Trash } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { CandidateProfile, CandidateProfileDraft, CandidateProfileModulePatch, ProfileModuleId } from '../../shared/models/job';
import {
  getProfileCompletion,
  getProfileModulePatch,
  getProfileModuleProgress,
  parseProfileEntries,
  PROFILE_MODULES,
  serializeProfileEntries
} from '../../profile';
import { useAiOperationOverlay } from '../components/AiOperationOverlay';
import { PageLayout } from '../components/PageLayout';
import type { Notify } from '../components/Toast';
import { enhanceProfileModule, isAbortError, saveCandidateProfile } from '../services/runtime';

interface Props {
  profile: CandidateProfile;
  onSaved: (profile: CandidateProfile) => void;
  onNotify: Notify;
  onDirtyChange?: (dirty: boolean) => void;
}

export function ProfilePage({ profile, onSaved, onNotify, onDirtyChange }: Props) {
  const [local, setLocal] = useState(profile);
  const [savedProfile, setSavedProfile] = useState(profile);
  const [selected, setSelected] = useState<ProfileModuleId>('projects');
  const [rightText, setRightText] = useState(() => moduleText(profile, 'projects'));
  const [hasPolished, setHasPolished] = useState(false);
  const [busy, setBusy] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stopPolish = useCallback(() => abortControllerRef.current?.abort(), []);
  const progress = useMemo(() => getProfileModuleProgress(local), [local]);
  const completion = getProfileCompletion(local);
  const module = PROFILE_MODULES.find((item) => item.id === selected)!;
  const sourceText = moduleText(local, selected);
  const isDirty = useMemo(
    () => JSON.stringify(toDraft(local)) !== JSON.stringify(toDraft(savedProfile)),
    [local, savedProfile]
  );
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  useAiOperationOverlay({
    active: busy,
    kind: 'profile',
    title: `正在润色${module.label}`,
    progress: {
      total: 1,
      done: 0,
      currentLabel: `正在整理并优化「${module.label}」中的事实表达`
    },
    onCancel: stopPolish
  });

  const save = async () => {
    try {
      const saved = await saveCandidateProfile(toDraft(local));
      setLocal(saved);
      setSavedProfile(saved);
      onSaved(saved);
      onNotify('个人画像已保存');
    } catch (cause) {
      onNotify(cause instanceof Error ? cause.message : '个人画像保存失败', 'error');
    }
  };

  const polish = async () => {
    if (!rightText.trim()) { onNotify('请先在右侧输入需要润色的内容', 'warning'); return; }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    setBusy(true);
    try {
      const result = patchText(
        await enhanceProfileModule(selected, rightText, { signal: abortController.signal }),
        selected
      );
      if (!result) throw new Error('AI 没有返回可用的润色结果');
      setRightText(result);
      setHasPolished(true);
      if (sameMeaningfulText(result, rightText)) {
        onNotify('模型没有产生可见改写，已保留原文；请补充更具体的职责或成果后重试。', 'warning');
      } else {
        onNotify('润色完成，请确认后替换左侧');
      }
    } catch (cause) {
      if (isAbortError(cause)) {
        onNotify('已停止等待，当前内容保持不变。', 'warning');
        return;
      }
      onNotify(cause instanceof Error ? cause.message : 'AI 润色失败', 'error');
    } finally {
      if (abortControllerRef.current === abortController) abortControllerRef.current = null;
      setBusy(false);
    }
  };

  const updateSource = (text: string) => setLocal((current) => ({ ...current, ...textPatch(selected, text) }));
  const adopt = () => {
    updateSource(rightText);
    setHasPolished(false);
    onNotify('已替换左侧内容');
  };

  const selectModule = (moduleId: ProfileModuleId) => {
    if (moduleId === selected) return;
    if (hasPolished && !window.confirm('当前有尚未采用的润色结果，切换模块后会丢弃它。确定继续吗？')) return;
    setSelected(moduleId);
    setRightText(moduleText(local, moduleId));
    setHasPolished(false);
  };

  return (
      <PageLayout
        title="个人画像"
        className="profile-page"
        actions={(
          <>
            <span className="completion-chip">{completion.completed}/{completion.total} 已完成</span>
            <span className={`profile-save-status ${isDirty ? 'is-dirty' : 'is-saved'}`}>
              <Circle size={9} weight="fill" />{isDirty ? '未保存修改' : '已保存'}
            </span>
          </>
        )}
      >
        <div className="profile-body">
          <div className="profile-progress" aria-hidden="true"><span style={{ width: `${completion.percentage}%` }} /></div>
          <div className="profile-layout">
            <aside className="surface profile-modules">
              <div className="surface-title"><h2>画像模块</h2></div>
              <div className="module-list">{progress.map((item) => {
                const definition = PROFILE_MODULES.find((candidate) => candidate.id === item.id)!;
                return (
                  <button
                    key={item.id}
                    className={`module-row ${selected === item.id ? 'is-selected' : ''}`}
                    onClick={() => selectModule(item.id)}
                  >
                    <span className={`module-check is-${item.status}`}>
                      {item.status === 'completed'
                        ? <CheckCircle size={20} weight="fill" />
                        : item.status === 'in_progress'
                          ? <PencilSimple size={17} />
                          : <Circle size={20} />}
                    </span>
                    <span><strong>{definition.label}</strong><small>{statusLabel(item.status)}</small></span>
                    <em>{item.completedFields}/{item.requiredFields}</em>
                  </button>
                );
              })}</div>
            </aside>

            <section className="surface profile-editor">
              <div className="surface-title">
                <h2>{module.label}</h2>
                <span className="editor-status"><Circle size={9} weight="fill" />状态自动更新</span>
              </div>
              <div className="profile-compare">
                <div className="profile-pane source-pane">
                  <div className="pane-heading"><div><span>01</span><strong>当前内容</strong></div></div>
                  <ProfileFields
                    moduleId={selected}
                    profile={local}
                    text={sourceText}
                    onTextChange={updateSource}
                    onProfileChange={(patch) => setLocal((current) => ({ ...current, ...patch }))}
                  />
                </div>
                <div className="profile-pane polish-pane">
                  <div className="pane-heading"><div><span>02</span><strong>输入与润色</strong></div></div>
                  <label className="editor-field">
                    <span>自由输入</span>
                    <textarea
                      value={rightText}
                      onChange={(event) => {
                        setRightText(event.target.value);
                        setHasPolished(false);
                      }}
                      placeholder="在这里自由输入需要润色的内容"
                    />
                  </label>
                  <div className="pane-actions">
                    <button className="button button-accent" disabled={busy || !module.aiPolishable} onClick={() => void polish()}>
                      <MagicWand size={16} />{busy ? '正在润色…' : 'AI 润色'}
                    </button>
                    <button className="button button-accent" disabled={!hasPolished} onClick={adopt}>确认并替换左侧</button>
                  </div>
                </div>
              </div>
              <div className="profile-save-bar">
                <div className="profile-save-copy">
                  <strong>{isDirty ? '当前画像有未保存修改' : '当前画像已保存'}</strong>
                  <small>
                    {hasPolished
                      ? '右侧润色结果尚未替换左侧内容。'
                      : 'AI 润色只生成预览，确认替换后仍需保存画像。'}
                  </small>
                </div>
                <button className="button button-primary" disabled={busy || !isDirty} onClick={() => void save()}>
                  <CheckCircle size={16} />保存画像
                </button>
              </div>
            </section>
          </div>
        </div>
      </PageLayout>
  );
}

function ProfileFields({ moduleId, profile, text, onTextChange, onProfileChange }: { moduleId: ProfileModuleId; profile: CandidateProfile; text: string; onTextChange: (text: string) => void; onProfileChange: (patch: Partial<CandidateProfile>) => void }) {
  if (moduleId === 'personal') {
    return (
      <div className="field-grid compact-fields personal-fields">
        <ProfilePhotoField value={profile.profilePhotoDataUrl} onChange={(profilePhotoDataUrl) => onProfileChange({ profilePhotoDataUrl })} />
        <Field label="姓名" value={profile.name ?? ''} onChange={(name) => onProfileChange({ name })} />
        <Field label="年龄" value={profile.age ?? ''} onChange={(age) => onProfileChange({ age })} />
        <Field label="手机" value={profile.phone ?? ''} onChange={(phone) => onProfileChange({ phone })} />
        <Field label="邮箱" value={profile.email ?? ''} onChange={(email) => onProfileChange({ email })} />
        <Field label="所在城市" value={profile.currentCity ?? ''} onChange={(currentCity) => onProfileChange({ currentCity })} />
        <ListField label="目标岗位" value={profile.targetRoles} placeholder="每行填写一个目标岗位，例如：AI 产品经理" onChange={(targetRoles) => onProfileChange({ targetRoles })} />
        <ListField label="目标城市" value={profile.targetCities} placeholder="每行填写一个目标城市" onChange={(targetCities) => onProfileChange({ targetCities })} />
        <label className="personal-select-field">
          <span>工作方式</span>
          <select value={profile.remotePreference} onChange={(event) => onProfileChange({ remotePreference: event.target.value as CandidateProfile['remotePreference'] })}>
            <option value="any">不限</option>
            <option value="onsite">到岗办公</option>
            <option value="hybrid">混合办公</option>
            <option value="remote">远程办公</option>
          </select>
        </label>
        <Field label="薪资预期" value={profile.salaryExpectation ?? ''} onChange={(salaryExpectation) => onProfileChange({ salaryExpectation })} />
      </div>
    );
  }
  if (moduleId === 'projects') {
    return (
      <UnifiedExperienceField
        kind="projects"
        value={text}
        onChange={onTextChange}
      />
    );
  }
  if (moduleId === 'work') {
    return (
      <UnifiedExperienceField
        kind="work"
        value={text}
        onChange={onTextChange}
      />
    );
  }
  return <label className="editor-field"><span>模块内容</span><textarea value={text} onChange={(event) => onTextChange(event.target.value)} placeholder={placeholderFor(moduleId)} /></label>;
}

function ProfilePhotoField({ value, onChange }: { value?: string; onChange: (value?: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => onChange(typeof reader.result === 'string' ? reader.result : undefined);
    reader.readAsDataURL(file);
  };

  return (
    <div className="profile-photo-field">
      <span>个人照片</span>
      <div className="profile-photo-control">
        <div className="profile-photo-preview">
          {value ? <img src={value} alt="个人照片预览" /> : <ImageSquare size={28} />}
        </div>
        <div className="profile-photo-actions">
          <input ref={inputRef} className="profile-photo-input" type="file" accept="image/*" onChange={handleChange} />
          <button className="button button-compact" type="button" onClick={() => inputRef.current?.click()}><ImageSquare size={15} />{value ? '更换照片' : '上传照片'}</button>
          {value && <button className="button button-compact" type="button" onClick={() => { onChange(undefined); if (inputRef.current) inputRef.current.value = ''; }}><Trash size={15} />移除</button>}
          <small>支持 JPG、PNG 等图片</small>
        </div>
      </div>
    </div>
  );
}

function UnifiedExperienceField({
  kind,
  value,
  onChange
}: {
  kind: 'work' | 'projects';
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="editor-field experience-freeform-field">
      <span>{kind === 'projects' ? '完整项目经历' : '完整工作经历'}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholderFor(kind)}
      />
    </label>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label><span>{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

function ListField({ label, value, placeholder, onChange }: { label: string; value: string[]; placeholder: string; onChange: (value: string[]) => void }) {
  return (
    <label className="personal-list-field">
      <span>{label}</span>
      <textarea value={value.join('\n')} placeholder={placeholder} onChange={(event) => onChange(event.target.value.split('\n'))} />
    </label>
  );
}

function moduleText(profile: CandidateProfile, id: ProfileModuleId) {
  if (id === 'work') return serializeUnifiedExperiences(profile.workExperiences);
  if (id === 'projects') return serializeUnifiedExperiences(profile.projectExperiences);
  const patch = getProfileModulePatch(profile, id);
  return [
    patch.name,
    patch.phone,
    patch.email,
    patch.currentCity,
    serializeProfileEntries(patch.workExperiences),
    serializeProfileEntries(patch.projectExperiences),
    serializeProfileEntries(patch.educationExperiences),
    patch.skills?.join('\n'),
    patch.strengths?.join('\n'),
    patch.resumeSummary
  ].filter(Boolean).join('\n');
}

function textPatch(id: ProfileModuleId, text: string): CandidateProfileModulePatch {
  const lines = text.split('\n');
  if (id === 'work') return { workExperiences: text.trim() ? [text] : [] };
  if (id === 'projects') return { projectExperiences: text.trim() ? [text] : [] };
  if (id === 'education') return { educationExperiences: parseProfileEntries(text) };
  if (id === 'skills') return { skills: lines.slice(0, Math.ceil(lines.length / 2)), strengths: lines.slice(Math.ceil(lines.length / 2)) };
  if (id === 'summary') return { resumeSummary: text };
  return {};
}

function patchText(patch: CandidateProfileModulePatch, moduleId: ProfileModuleId) {
  if (moduleId === 'work') return serializeUnifiedExperiences(patch.workExperiences);
  if (moduleId === 'projects') return serializeUnifiedExperiences(patch.projectExperiences);
  if (moduleId === 'education') return serializeProfileEntries(patch.educationExperiences);
  return Object.values(patch).flatMap((value) => Array.isArray(value) ? value : value ? [value] : []).join('\n');
}
function serializeUnifiedExperiences(entries: string[] | undefined) {
  return (entries ?? []).filter((entry) => entry.trim()).join('\n\n');
}
function sameMeaningfulText(left: string, right: string) {
  const normalize = (value: string) => value.replace(/\s+|---/g, '');
  return normalize(left) === normalize(right);
}
function toDraft(profile: CandidateProfile): CandidateProfileDraft { const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = profile; return draft; }
function statusLabel(status: 'pending' | 'in_progress' | 'completed') { return status === 'completed' ? '已完成' : status === 'in_progress' ? '填写中' : '待补充'; }
function placeholderFor(id: ProfileModuleId) { return id === 'projects' ? '直接粘贴或填写全部项目经历，保持你习惯的段落和换行即可' : id === 'work' ? '直接粘贴或填写全部工作经历，保持你习惯的段落和换行即可' : id === 'skills' ? '每行填写一项技能或优势' : '每行填写一条真实信息'; }
