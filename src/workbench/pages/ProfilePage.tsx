import { CheckCircle, Circle, MagicWand, PencilSimple } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import type { CandidateProfile, CandidateProfileDraft, CandidateProfileModulePatch, ProfileModuleId } from '../../shared/models/job';
import { getProfileCompletion, getProfileModulePatch, getProfileModuleProgress, mergeProfileModulePatch, PROFILE_MODULES } from '../../profile';
import { enhanceProfileModule, saveCandidateProfile } from '../services/runtime';

interface Props { profile: CandidateProfile; onSaved: (profile: CandidateProfile) => void; }

export function ProfilePage({ profile, onSaved }: Props) {
  const [local, setLocal] = useState<CandidateProfile>(profile);
  const [selected, setSelected] = useState<ProfileModuleId>('projects');
  const [polished, setPolished] = useState('');
  const [busy, setBusy] = useState(false);
  const progress = useMemo(() => getProfileModuleProgress(local), [local]);
  const completion = getProfileCompletion(local);
  const selectedModule = PROFILE_MODULES.find((module) => module.id === selected)!;
  const currentText = getModuleText(local, selected);
  const updateText = (text: string) => setLocal((current) => ({ ...current, ...textToPatch(selected, text) }));
  const save = async () => { const saved = await saveCandidateProfile(toDraft(local)); setLocal(saved); onSaved(saved); };
  const polish = async () => { setBusy(true); try { setPolished(''); setPolished(extractText(await enhanceProfileModule(selected, currentText))); } finally { setBusy(false); } };
  const adopt = () => { if (polished) updateText(polished); setPolished(''); };
  return <>
    <header className="page-header"><div><p className="eyebrow">分批填写 · 每一步都会自动保存完成状态</p><h1>个人画像</h1><p>先完善模块，再让 AI 针对当前模块润色；勾选状态会随内容自动更新。</p></div><div className="page-actions"><span className="completion-chip">{completion.completed}/{completion.total} 已完成</span><button className="button button-primary" onClick={() => void save()}><CheckCircle size={16} /> 保存画像</button></div></header>
    <div className="profile-layout"><section className="profile-modules surface"><div className="surface-title"><h2>画像模块</h2><span className="muted small">点击进入填写</span></div><div className="module-grid">{progress.map((item) => { const definition = PROFILE_MODULES.find((module) => module.id === item.id)!; return <button key={item.id} className={`module-card ${selected === item.id ? 'is-selected' : ''}`} onClick={() => { setSelected(item.id); setPolished(''); }}><span className={`module-check is-${item.status}`}>{item.status === 'completed' ? <CheckCircle size={21} weight="fill" /> : item.status === 'in_progress' ? <PencilSimple size={18} /> : <Circle size={21} />}</span><span className="module-copy"><strong>{definition.label}</strong><small>{item.status === 'completed' ? '已完成' : item.status === 'in_progress' ? '填写中' : '待补充'}</small><em>{definition.helper}</em></span><span className="module-index">{item.completedFields}/{item.requiredFields}</span></button>; })}</div></section><section className="surface profile-editor"><div className="surface-title"><div><h2>{selectedModule.label}</h2><p className="muted">{selectedModule.helper}</p></div><span className="editor-status"><Circle size={10} weight="fill" /> 自动更新状态</span></div><EditorFields moduleId={selected} profile={local} text={currentText} onChange={updateText} /><div className="editor-footer"><button className="button" disabled={busy} onClick={() => void polish()}><MagicWand size={16} /> {busy ? '润色中…' : 'AI 润色当前模块'}</button>{polished && <div className="polish-result"><div><strong>润色结果</strong><p>{polished}</p></div><button className="button button-primary" onClick={adopt}>采用结果</button></div>}</div></section></div>
  </>;
}

function EditorFields({ moduleId, profile, text, onChange }: { moduleId: ProfileModuleId; profile: CandidateProfile; text: string; onChange: (text: string) => void }) { if (moduleId === 'personal') return <div className="field-grid">{[['姓名', profile.name ?? '', (value: string) => onChange(value)], ['手机', profile.phone ?? '', (value: string) => onChange(`${value}\n${profile.email ?? ''}\n${profile.currentCity ?? ''}`)], ['邮箱', profile.email ?? '', (value: string) => onChange(`${profile.phone ?? ''}\n${value}\n${profile.currentCity ?? ''}`)], ['所在城市', profile.currentCity ?? '', (value: string) => onChange(`${profile.phone ?? ''}\n${profile.email ?? ''}\n${value}`)]].map(([label, value, handler]) => <label key={label as string}><span>{label as string}</span><input value={value as string} onChange={(event) => (handler as (value: string) => void)(event.target.value)} /></label>)}</div>; return <label className="editor-field"><span>模块内容</span><textarea value={text} onChange={(event) => onChange(event.target.value)} placeholder="输入你的经历、成果或关键词，支持分行填写…" rows={10} /></label>; }
function getModuleText(profile: CandidateProfile, id: ProfileModuleId) { const patch = getProfileModulePatch(profile, id); return [patch.name, patch.phone, patch.email, patch.currentCity, patch.workExperiences?.join('\n'), patch.projectExperiences?.join('\n'), patch.educationExperiences?.join('\n'), patch.skills?.join('、'), patch.strengths?.join('、'), patch.resumeSummary].filter(Boolean).join('\n'); }
function textToPatch(id: ProfileModuleId, text: string): Partial<CandidateProfileDraft> { const lines = text.split('\n').map((line) => line.trim()).filter(Boolean); if (id === 'personal') return { name: lines[0] ?? '', phone: lines[1] ?? '', email: lines[2] ?? '', currentCity: lines[3] ?? '' }; if (id === 'work') return { workExperiences: lines }; if (id === 'projects') return { projectExperiences: lines }; if (id === 'education') return { educationExperiences: lines }; if (id === 'skills') return { skills: lines, strengths: lines }; return { resumeSummary: text.trim() }; }
function toDraft(profile: CandidateProfile): CandidateProfileDraft { const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = profile; return draft; }
function extractText(patch: CandidateProfileModulePatch) { return Object.values(patch).flatMap((value) => Array.isArray(value) ? value : value ? [value] : []).join('\n'); }
