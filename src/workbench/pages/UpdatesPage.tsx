import { ArrowSquareOut, CheckCircle, DownloadSimple, ListBullets } from '@phosphor-icons/react';
import { useState } from 'react';
import { getBundledVersionContent, type VersionContentState } from '../../shared/services/version-content';
import type { Notify } from '../components/Toast';
import { PageLayout } from '../components/PageLayout';

export type UpdatesTab = 'latest' | 'check';

interface UpdatesPageProps {
  onNotify: Notify;
  versionContent?: VersionContentState;
  onCheck: () => Promise<VersionContentState>;
  initialTab?: UpdatesTab;
  embedded?: boolean;
}

export function UpdatesPage({ onNotify, versionContent, onCheck, initialTab = 'latest', embedded = false }: UpdatesPageProps) {
  const [activeTab, setActiveTab] = useState<UpdatesTab>(initialTab);
  const content = versionContent ?? getBundledVersionContent();
  const updatesContent = <UpdatesContent activeTab={activeTab} setActiveTab={setActiveTab} content={content} onCheck={onCheck} onNotify={onNotify} showTabs={!embedded} />;

  if (embedded) return updatesContent;

  return (
    <PageLayout
      title="版本更新"
      actions={<span className="version-label">当前版本 v{content.currentVersion}</span>}
      className="support-page updates-page"
    >
      {updatesContent}
    </PageLayout>
  );
}

function UpdatesContent({ activeTab, setActiveTab, content, onCheck, onNotify, showTabs }: { activeTab: UpdatesTab; setActiveTab: (tab: UpdatesTab) => void; content: VersionContentState; onCheck: () => Promise<VersionContentState>; onNotify: Notify; showTabs: boolean }) {
  return <>
    {showTabs && <div className="updates-tabs" role="tablist" aria-label="版本信息">
      <button className={`updates-tab ${activeTab === 'latest' ? 'is-active' : ''}`} type="button" role="tab" aria-selected={activeTab === 'latest'} onClick={() => setActiveTab('latest')}>最新动态</button>
      <button className={`updates-tab ${activeTab === 'check' ? 'is-active' : ''}`} type="button" role="tab" aria-selected={activeTab === 'check'} onClick={() => setActiveTab('check')}>检查更新</button>
    </div>}
    <div className="updates-center">
      {activeTab === 'latest' ? <LatestRelease release={content.latestRelease} releaseHistory={content.releaseHistory} fromCache={content.fromCache} /> : <CheckForUpdates content={content} onCheck={onCheck} onNotify={onNotify} />}
    </div>
  </>;
}

function LatestRelease({ release, releaseHistory, fromCache }: { release: VersionContentState['latestRelease']; releaseHistory: VersionContentState['releaseHistory']; fromCache: boolean }) {
  return (
    <section className="update-card surface" aria-labelledby="latest-release-title">
      <div className="update-icon"><ListBullets size={38} weight="bold" /></div>
      <span className="focus-kicker">最新动态</span>
      <h2 id="latest-release-title">Job助手 v{release.version}</h2>
      <p className="update-subtitle">{release.title}</p>

      <div className="update-highlights update-highlights-first">
        <h3><ListBullets size={17} /> 本次更新</h3>
        <ul>{release.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
      </div>

      {releaseHistory.length > 1 && <div className="update-history">
        <h3>版本历史</h3>
        <ul>{releaseHistory.map((item) => <li key={item.version}><strong>v{item.version}</strong><span>{item.title}</span></li>)}</ul>
      </div>}

      <div className="update-footnote">
        <span><CheckCircle size={17} /> {fromCache ? '缓存内容' : '已同步'}</span>
        <span>发布于 {formatPublishedAt(release.publishedAt)}</span>
      </div>
    </section>
  );
}

function CheckForUpdates({ content, onCheck, onNotify }: { content: VersionContentState; onCheck: () => Promise<VersionContentState>; onNotify: Notify }) {
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      const next = await onCheck();
      onNotify(next.hasUpdate ? `发现新版本 v${next.latestVersion}` : '当前已是最新版本', next.hasUpdate ? 'info' : 'success');
    } catch {
      onNotify('版本检查失败，将继续使用当前内容。', 'warning');
    } finally {
      setChecking(false);
    }
  };

  const openUpdatePage = () => window.open(content.storeURL, '_blank', 'noopener,noreferrer');

  return (
    <section className="update-card surface" aria-labelledby="check-update-title">
      <div className="update-icon"><CheckCircle size={38} weight="bold" /></div>
      <span className="focus-kicker">检查更新</span>
      <h2 id="check-update-title">{content.hasUpdate ? `发现新版本 v${content.latestVersion}` : '当前已是最新版本'}</h2>
      <p className="update-subtitle">当前版本 v{content.currentVersion}，最新版本 v{content.latestVersion}</p>

      <div className="version-compare">
        <div><span>当前版本</span><strong>v{content.currentVersion}</strong></div>
        <div><span>最新版本</span><strong>v{content.latestVersion}</strong></div>
      </div>

      <div className="update-action-group">
        {content.hasUpdate && <button className="button button-primary" type="button" onClick={openUpdatePage}>去更新 <ArrowSquareOut size={17} /></button>}
        <button className="button" type="button" onClick={() => void check()} disabled={checking}>{checking ? '检查中…' : '重新检查'}</button>
      </div>
      <p className="update-hint"><DownloadSimple size={15} /> {content.status === 'offline' ? '当前显示缓存内容，网络恢复后可重新检查' : '版本检查不会影响职位数据和工作台使用'}</p>
    </section>
  );
}

function formatPublishedAt(value: string) {
  const [year, month, day] = value.split('-');
  return `${year}年${Number(month)}月${Number(day)}日`;
}
