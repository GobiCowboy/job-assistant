import { ArrowRight, DownloadSimple, X } from '@phosphor-icons/react';
import type { VersionContentState } from '../../shared/services/version-content';

export function UpdatePrompt({
  content,
  onView,
  onLater
}: {
  content: VersionContentState;
  onView: () => void;
  onLater: () => void;
}) {
  return (
    <div className="update-prompt-overlay">
      <aside className="update-prompt" role="dialog" aria-modal="true" aria-labelledby="update-prompt-title">
        <div className="update-prompt-icon"><DownloadSimple size={18} weight="bold" /></div>
        <div className="update-prompt-copy">
          <span className="focus-kicker">发现新版本</span>
          <strong id="update-prompt-title">Job助手 v{content.latestVersion}</strong>
          <p>{content.latestRelease.title}</p>
          <div className="update-prompt-actions">
            <button className="button button-primary" type="button" onClick={onView}>查看更新 <ArrowRight size={15} /></button>
            <button className="button button-quiet" type="button" onClick={onLater}>稍后</button>
          </div>
        </div>
        <button className="update-prompt-close" type="button" onClick={onLater} aria-label="关闭更新提醒"><X size={15} /></button>
      </aside>
    </div>
  );
}
