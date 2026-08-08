import { CheckCircle, DownloadSimple, ListBullets } from '@phosphor-icons/react';
import { useState } from 'react';
import releaseContent from '../../../release-content/releases/0.1.0.json';
import type { Notify } from '../components/Toast';
import { PageLayout } from '../components/PageLayout';

const CURRENT_VERSION = '0.1.0';
const LATEST_VERSION = releaseContent.version;

type UpdatesTab = 'latest' | 'check';

interface UpdatesPageProps {
  onNotify: Notify;
}

export function UpdatesPage({ onNotify }: UpdatesPageProps) {
  const [activeTab, setActiveTab] = useState<UpdatesTab>('latest');
  const hasUpdate = LATEST_VERSION !== CURRENT_VERSION;

  return (
    <PageLayout
      title="版本更新"
      actions={<span className="version-label">当前版本 v{CURRENT_VERSION}</span>}
      className="support-page updates-page"
    >
      <div className="updates-tabs" role="tablist" aria-label="版本信息">
        <button className={`updates-tab ${activeTab === 'latest' ? 'is-active' : ''}`} type="button" role="tab" aria-selected={activeTab === 'latest'} onClick={() => setActiveTab('latest')}>
          最新动态
        </button>
        <button className={`updates-tab ${activeTab === 'check' ? 'is-active' : ''}`} type="button" role="tab" aria-selected={activeTab === 'check'} onClick={() => setActiveTab('check')}>
          检查更新
        </button>
      </div>

      <div className="updates-center">
        {activeTab === 'latest' ? (
          <LatestRelease />
        ) : (
          <CheckForUpdates hasUpdate={hasUpdate} onNotify={onNotify} />
        )}
      </div>
    </PageLayout>
  );
}

function LatestRelease() {
  return (
    <section className="update-card surface" aria-labelledby="latest-release-title">
      <div className="update-icon"><ListBullets size={38} weight="bold" /></div>
      <span className="focus-kicker">最新动态</span>
      <h2 id="latest-release-title">Job助手 v{releaseContent.version}</h2>
      <p className="update-subtitle">{releaseContent.title}</p>

      <div className="update-highlights update-highlights-first">
        <h3><ListBullets size={17} /> 本次更新</h3>
        <ul>{releaseContent.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
      </div>

      <div className="update-footnote">
        <span><CheckCircle size={17} /> 已发布</span>
        <span>发布于 {formatPublishedAt(releaseContent.publishedAt)}</span>
      </div>
    </section>
  );
}

function formatPublishedAt(value: string) {
  const [year, month, day] = value.split('-');
  return `${year}年${Number(month)}月${Number(day)}日`;
}

function CheckForUpdates({ hasUpdate, onNotify }: { hasUpdate: boolean; onNotify: Notify }) {
  const openUpdatePage = () => onNotify('正式下载页尚未配置，请先接入 Chrome Web Store 地址', 'warning');

  return (
    <section className="update-card surface" aria-labelledby="check-update-title">
      <div className="update-icon"><CheckCircle size={38} weight="bold" /></div>
      <span className="focus-kicker">检查更新</span>
      <h2 id="check-update-title">{hasUpdate ? `发现新版本 v${LATEST_VERSION}` : '当前已是最新版本'}</h2>
      <p className="update-subtitle">当前版本 v{CURRENT_VERSION}，最新版本 v{LATEST_VERSION}</p>

      <div className="version-compare">
        <div><span>当前版本</span><strong>v{CURRENT_VERSION}</strong></div>
        <div><span>最新版本</span><strong>v{LATEST_VERSION}</strong></div>
      </div>

      {hasUpdate ? (
        <button className="button button-primary update-action" type="button" onClick={openUpdatePage}>去更新</button>
      ) : (
        <button className="button update-action" type="button" onClick={() => onNotify('当前已是最新版本', 'success')}>重新检查</button>
      )}
      <p className="update-hint"><DownloadSimple size={15} /> 版本检查不会影响职位数据和工作台使用</p>
    </section>
  );
}
