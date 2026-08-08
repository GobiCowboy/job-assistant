import { ArrowSquareOut, CheckCircle, DownloadSimple, ListBullets } from '@phosphor-icons/react';
import type { Notify } from '../components/Toast';
import { PageLayout } from '../components/PageLayout';

const CURRENT_VERSION = '0.1.0';
const LATEST_VERSION = '0.2.0';

interface UpdatesPageProps {
  onNotify: Notify;
}

export function UpdatesPage({ onNotify }: UpdatesPageProps) {
  const openUpdatePage = () => onNotify('正式下载页尚未配置，请先接入 Chrome Web Store 地址', 'warning');

  return (
    <PageLayout
      title="版本更新"
      actions={<span className="version-label">当前版本 v{CURRENT_VERSION}</span>}
      className="support-page updates-page"
    >
      <div className="updates-center">
        <section className="update-card surface" aria-labelledby="update-title">
          <div className="update-icon"><DownloadSimple size={38} weight="bold" /></div>
          <span className="focus-kicker">发现新版本</span>
          <h2 id="update-title">Job助手 v{LATEST_VERSION}</h2>
          <p className="update-subtitle">职位 AI 分析上线</p>

          <div className="version-compare">
            <div><span>当前版本</span><strong>v{CURRENT_VERSION}</strong></div>
            <div><span>最新版本</span><strong>v{LATEST_VERSION}</strong></div>
          </div>

          <button className="button button-primary update-action" type="button" onClick={openUpdatePage}>
            去更新 <ArrowSquareOut size={17} />
          </button>
          <p className="update-hint"><ArrowSquareOut size={15} /> 将在浏览器中打开下载页面</p>

          <div className="update-highlights">
            <h3><ListBullets size={17} /> 更新亮点</h3>
            <ul>
              <li>新增职位推荐与投递优先级分析</li>
              <li>支持保存职位分析结果</li>
              <li>优化工作台加载速度</li>
            </ul>
          </div>
        </section>

        <div className="update-footnote">
          <span><CheckCircle size={17} /> 安全更新</span>
          <span>发布于 2026年8月10日</span>
        </div>
      </div>
    </PageLayout>
  );
}
