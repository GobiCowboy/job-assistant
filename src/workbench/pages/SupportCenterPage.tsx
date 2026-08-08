import { useState, type ComponentType } from 'react';
import { GithubLogo, Lightbulb, PaperPlaneTilt, Question, ShieldCheck, Sparkle, Wrench, X } from '@phosphor-icons/react';
import type { Notify } from '../components/Toast';
import { PageLayout } from '../components/PageLayout';
import { HelpPage } from './HelpPage';
import { UpdatesPage, type UpdatesTab } from './UpdatesPage';
import type { VersionContentState } from '../../shared/services/version-content';

export type SupportCenterTab = 'help' | 'latest' | 'check' | 'feedback';

interface SupportCenterPageProps {
  versionContent: VersionContentState | null;
  onCheck: () => Promise<VersionContentState>;
  onNotify: Notify;
  initialTab?: SupportCenterTab;
}

export function SupportCenterPage({ versionContent, onCheck, onNotify, initialTab = 'help' }: SupportCenterPageProps) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const currentHelp = versionContent?.currentHelp;
  const currentVersion = versionContent?.currentVersion ?? '0.1.0';
  const localFeedbackURL = import.meta.env.VITE_FEEDBACK_URL?.trim();

  return (
    <PageLayout title="帮助与更新" hideHeader className="support-page support-center-page">
      <div className="support-center-layout">
        <div className="support-center-toolbar">
          <nav className="support-center-nav" aria-label="帮助与更新目录" role="tablist">
            <SupportNavItem active={activeTab === 'help'} icon={Question} label="使用帮助" onClick={() => setActiveTab('help')} />
            <SupportNavItem active={activeTab === 'latest'} icon={Sparkle} label="最新动态" onClick={() => setActiveTab('latest')} />
            <SupportNavItem active={activeTab === 'check'} icon={Wrench} label="检查更新" onClick={() => setActiveTab('check')} />
            <SupportNavItem active={activeTab === 'feedback'} icon={Lightbulb} label="意见反馈" onClick={() => setActiveTab('feedback')} />
          </nav>
          <span className="version-label">当前版本 v{currentVersion}</span>
        </div>

        <main className="support-center-main">
          {activeTab === 'help' && <HelpPage document={currentHelp} embedded />}
          {(activeTab === 'latest' || activeTab === 'check') && <UpdatesPage versionContent={versionContent ?? undefined} onCheck={onCheck} onNotify={onNotify} initialTab={activeTab as UpdatesTab} embedded />}
          {activeTab === 'feedback' && <FeedbackPanel currentVersion={currentVersion} feedbackURL={localFeedbackURL || versionContent?.manifest.feedbackURL} />}
        </main>
      </div>
    </PageLayout>
  );
}

type SupportIcon = ComponentType<{ size?: number; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' }>;

function SupportNavItem({ active, icon: Icon, label, onClick }: { active: boolean; icon: SupportIcon; label: string; onClick: () => void }) {
  return <button className={`support-center-nav-item ${active ? 'is-active' : ''}`} type="button" role="tab" aria-selected={active} onClick={onClick}><Icon size={18} /><span>{label}</span></button>;
}

function FeedbackPanel({ currentVersion, feedbackURL = 'https://github.com/GobiCowboy/job-assistant/issues/new' }: { currentVersion: string; feedbackURL?: string }) {
  const [feedbackType, setFeedbackType] = useState<'功能建议' | '问题反馈' | '体验意见'>('体验意见');
  const [details, setDetails] = useState('');

  const openFeedback = () => {
    if (!details.trim()) return;
    const subject = encodeURIComponent(`智聘工作站${feedbackType} v${currentVersion}`);
    const body = encodeURIComponent(`产品：智聘工作站\n版本：v${currentVersion}\n系统平台：${getPlatformLabel()}\n反馈类型：${feedbackType}\n当前页面/模块：意见反馈\n\n具体内容：\n${details.trim()}\n`);
    const href = feedbackURL.startsWith('mailto:')
      ? `${feedbackURL}?subject=${subject}&body=${body}`
      : `${feedbackURL}${feedbackURL.includes('?') ? '&' : '?'}title=${subject}&body=${body}`;
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  return (
    <article className="support-feedback surface">
      <div className="support-feedback-icon"><Lightbulb size={28} weight="bold" /></div>
      <span className="focus-kicker">意见反馈</span>
      <h2>告诉我们如何变得更好</h2>
      <div className="support-feedback-field">
        <label>反馈类型</label>
        <div className="support-feedback-types" role="radiogroup" aria-label="反馈类型">
          {(['功能建议', '问题反馈', '体验意见'] as const).map((type) => <button key={type} className={feedbackType === type ? 'is-active' : ''} type="button" role="radio" aria-checked={feedbackType === type} onClick={() => setFeedbackType(type)}>{type}</button>)}
        </div>
      </div>
      <div className="support-feedback-field">
        <label htmlFor="feedback-details">具体内容</label>
        <textarea id="feedback-details" value={details} onChange={(event) => setDetails(event.target.value)} placeholder="请描述你的建议、遇到的问题或使用感受…" />
      </div>
      <div className="support-feedback-meta">
        <span><PaperPlaneTilt size={19} /> 当前页面：意见反馈</span>
        <span><GithubLogo size={19} /> 反馈入口：GitHub Issues</span>
        <span><ShieldCheck size={19} /> 不会自动附加日志、截图或媒体</span>
      </div>
      <div className="support-feedback-actions">
        <button className="button" type="button" onClick={() => { setFeedbackType('体验意见'); setDetails(''); }}><X size={17} /> 取消</button>
        <button className="button button-primary" type="button" disabled={!details.trim()} onClick={openFeedback}>打开反馈入口 <GithubLogo size={17} /></button>
      </div>
      <small>点击后会打开 GitHub Issues，并预填反馈标题和内容；提交前请自行确认。</small>
    </article>
  );
}

function getPlatformLabel() {
  if (typeof navigator === 'undefined') return '未知平台';
  return navigator.platform || navigator.userAgent || '未知平台';
}
