import { useState, type ComponentType } from 'react';
import { BookOpen, Lightbulb, Question, Sparkle, Wrench } from '@phosphor-icons/react';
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

  return (
    <PageLayout title="帮助与更新" actions={<span className="version-label">当前版本 v{currentVersion}</span>} className="support-page support-center-page">
      <div className="support-center-layout">
        <aside className="support-center-sidebar surface" aria-label="帮助与更新目录">
          <div className="support-center-brand">
            <div className="support-center-brand-icon"><Question size={21} weight="bold" /></div>
            <strong>帮助与更新</strong>
            <span>智聘工作站</span>
          </div>
          <nav className="support-center-nav">
            <SupportNavItem active={activeTab === 'help'} icon={Question} label="使用帮助" onClick={() => setActiveTab('help')} />
            <SupportNavItem active={activeTab === 'latest'} icon={Sparkle} label="最新动态" onClick={() => setActiveTab('latest')} />
            <SupportNavItem active={activeTab === 'check'} icon={Wrench} label="检查更新" onClick={() => setActiveTab('check')} />
            <SupportNavItem active={activeTab === 'feedback'} icon={Lightbulb} label="意见反馈" onClick={() => setActiveTab('feedback')} />
          </nav>
          <div className="support-center-version"><span>当前版本</span><strong>v{currentVersion}</strong></div>
        </aside>

        <main className="support-center-main">
          {activeTab === 'help' && <HelpPage document={currentHelp} embedded />}
          {(activeTab === 'latest' || activeTab === 'check') && <UpdatesPage versionContent={versionContent ?? undefined} onCheck={onCheck} onNotify={onNotify} initialTab={activeTab as UpdatesTab} embedded />}
          {activeTab === 'feedback' && <FeedbackPanel currentVersion={currentVersion} feedbackURL={versionContent?.manifest.feedbackURL} />}
        </main>
      </div>
    </PageLayout>
  );
}

type SupportIcon = ComponentType<{ size?: number; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' }>;

function SupportNavItem({ active, icon: Icon, label, onClick }: { active: boolean; icon: SupportIcon; label: string; onClick: () => void }) {
  return <button className={`support-center-nav-item ${active ? 'is-active' : ''}`} type="button" onClick={onClick}><Icon size={18} /><span>{label}</span></button>;
}

function FeedbackPanel({ currentVersion, feedbackURL = 'mailto:https://github.com/GobiCowboy/job-assistant/issues/new' }: { currentVersion: string; feedbackURL?: string }) {
  const subject = encodeURIComponent(`智聘工作站意见反馈 v${currentVersion}`);
  const body = encodeURIComponent(`产品：智聘工作站\n版本：v${currentVersion}\n系统平台：\n反馈类型：功能建议 / 问题反馈 / 体验意见\n当前页面/模块：帮助与更新\n\n具体内容：\n`);
  const href = feedbackURL.startsWith('mailto:') ? `${feedbackURL}?subject=${subject}&body=${body}` : feedbackURL;

  return (
    <article className="support-feedback surface">
      <div className="support-feedback-icon"><Lightbulb size={28} weight="bold" /></div>
      <span className="focus-kicker">意见反馈</span>
      <h2>让智聘工作站变得更好</h2>
      <p>如果你有功能建议、体验意见，或者发现了还可以改进的地方，可以通过邮件告诉我们。</p>
      <div className="support-feedback-note"><BookOpen size={18} /><span>邮件会预填产品名称、版本、系统平台、反馈类型和当前模块；不会自动附加日志、截图或其他私人文件。</span></div>
      <a className="button button-primary support-feedback-action" href={href}>发送邮件反馈</a>
      <small>收件邮箱：https://github.com/GobiCowboy/job-assistant/issues/new</small>
    </article>
  );
}
