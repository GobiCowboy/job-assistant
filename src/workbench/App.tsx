import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import type { WorkbenchData, WorkbenchPage } from './types';
import { loadWorkbenchData, saveAiSettings, setCaptureEnabled, setWorkbenchWindowMode } from './services/runtime';
import { CapturePage } from './pages/CapturePage';
import { AnalysisPage } from './pages/AnalysisPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResumePage } from './pages/ResumePage';
import { SettingsPage } from './pages/SettingsPage';
import { HelpPage } from './pages/HelpPage';
import { UpdatesPage } from './pages/UpdatesPage';
import { SupportCenterPage, type SupportCenterTab } from './pages/SupportCenterPage';
import { Toast, type ToastMessage, type ToastTone } from './components/Toast';
import { UpdatePrompt } from './components/UpdatePrompt';
import { dismissVersionUpdate, loadVersionContent, type VersionContentState } from '../shared/services/version-content';
import type { JobAnalysis, OfficialAiProfile } from '../shared/models/job';
import { getAiProfile } from '../shared/config/ai';
import { AiOperationOverlayProvider } from './components/AiOperationOverlay';

const AUTO_REFRESH_MS = 2500;

export function App() {
  const [data, setData] = useState<WorkbenchData | null>(null);
  const [page, setPage] = useState<WorkbenchPage>('capture');
  const [searchQuery, setSearchQuery] = useState('');
  const [windowMode, setWindowMode] = useState<'half' | 'maximized'>('half');
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [versionContent, setVersionContent] = useState<VersionContentState | null>(null);
  const [updatePrompt, setUpdatePrompt] = useState<VersionContentState | null>(null);
  const [updatesInitialTab, setUpdatesInitialTab] = useState<'latest' | 'check'>('latest');
  const [supportInitialTab, setSupportInitialTab] = useState<SupportCenterTab>('help');
  const [profileDirty, setProfileDirty] = useState(false);
  const analyzingRef = useRef(false);
  const versionCheckStartedRef = useRef(false);
  const trialNoticeShownRef = useRef(false);

  const refresh = useCallback(async (options?: { quiet?: boolean }) => {
    try {
      if (!options?.quiet) {
        setError('');
      }
      // 分析进行中时跳过静默刷新，避免结果闪一下被冲掉
      if (options?.quiet && analyzingRef.current) {
        return;
      }

      const next = await loadWorkbenchData();
      setData((current) => {
        if (!current || !options?.quiet) {
          return next;
        }
        // 静默刷新：职位列表取最新，分析结果做合并，防止仅内存态结果被覆盖
        return {
          ...next,
          analyses: mergeAnalyses(current.analyses, next.analyses)
        };
      });
    } catch (cause) {
      if (!options?.quiet) {
        setError(cause instanceof Error ? cause.message : '加载工作台失败');
      }
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void refresh({ quiet: true });
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const runVersionCheck = useCallback(async () => {
    const next = await loadVersionContent({ forceNetwork: true });
    setVersionContent(next);
    return next;
  }, []);

  useEffect(() => {
    if (!data || versionCheckStartedRef.current) return;
    versionCheckStartedRef.current = true;
    void loadVersionContent().then((next) => {
      setVersionContent(next);
      if (next.shouldPrompt) setUpdatePrompt(next);
    });
  }, [data]);

  const notify = useCallback((text: string, tone: ToastTone = 'success') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    if (!data?.trialStatus || trialNoticeShownRef.current) return;
    trialNoticeShownRef.current = true;
    const remaining = (getAiProfile(data.settings, 'official') as OfficialAiProfile).remainingCredits;
    const suffix = typeof remaining === 'number' ? `，当前剩余 ${remaining} 次` : '';
    const notice = {
      claimed: ['新用户体验已到账：赠送 30 次求职助手额度', 'success' as const],
      restored: [`已恢复原有体验钱包${suffix}`, 'info' as const],
      existing_key: [`已检测到官方凭证${suffix}，不会重复发放体验次数`, 'info' as const],
      denied: ['本设备已经领取过体验次数，当前使用已有官方余额', 'warning' as const],
      limited: ['当前网络的体验领取次数已达上限，请使用已有凭证或购买次数', 'warning' as const],
      unavailable: ['暂未确认体验额度，请到 API 设置点击“测试连接”或“刷新次数”', 'warning' as const]
    } as const satisfies Record<NonNullable<WorkbenchData['trialStatus']>, readonly [string, ToastTone]>;
    const message = notice[data.trialStatus];
    notify(message[0], message[1]);
  }, [data, notify]);

  if (!data) {
    return <div className="loading-screen">正在加载智聘工作站…{error && <span>{error}</span>}</div>;
  }

  const updateData = (patch: Partial<WorkbenchData>) => setData((current) => current ? { ...current, ...patch } : current);
  const toggleCapture = async () => {
    const enabled = !data.state.captureEnabled;
    updateData({
      state: {
        ...data.state,
        captureEnabled: enabled,
        autoHoverEnabled: enabled ? data.state.autoHoverEnabled : false
      }
    });
    await setCaptureEnabled(enabled);
  };
  const toggleWindow = async () => {
    const next = windowMode === 'half' ? 'maximized' : 'half';
    setWindowMode(next);
    await setWorkbenchWindowMode(next);
  };
  const navigate = (next: WorkbenchPage) => {
    if (page === 'profile' && next !== 'profile' && profileDirty) {
      const confirmed = window.confirm('个人画像有未保存修改，确定离开吗？');
      if (!confirmed) return;
    }
    setPage(next);
  };

  let content;
  if (page === 'capture') {
    content = (
      <CapturePage
        data={data}
        searchQuery={searchQuery}
        onUpdate={updateData}
        onCaptureToggle={() => void toggleCapture()}
        onNotify={notify}
        onCleared={() => void refresh()}
      />
    );
  }
  if (page === 'analysis') {
    content = (
      <AnalysisPage
        data={data}
        searchQuery={searchQuery}
        onUpdate={updateData}
        onNotify={notify}
        onAnalyzingChange={(busy) => {
          analyzingRef.current = busy;
        }}
      />
    );
  }
  if (page === 'profile') content = <ProfilePage profile={data.profile} onSaved={(profile) => updateData({ profile })} onDirtyChange={setProfileDirty} onNotify={notify} />;
  if (page === 'resume') content = <ResumePage data={data} searchQuery={searchQuery} onUpdate={updateData} onNotify={notify} />;
  if (page === 'api') content = <SettingsPage settings={data.settings} onSaved={async (settings) => { const saved = await saveAiSettings(settings); updateData({ settings: saved }); return saved; }} onNotify={notify} />;
  if (page === 'help') content = <HelpPage document={versionContent?.currentHelp} />;
  if (page === 'updates') content = <UpdatesPage onNotify={notify} versionContent={versionContent ?? undefined} onCheck={runVersionCheck} initialTab={updatesInitialTab} />;
  if (page === 'support') content = <SupportCenterPage versionContent={versionContent} onCheck={runVersionCheck} onNotify={notify} initialTab={supportInitialTab} />;

  const closeUpdatePrompt = async () => {
    if (!updatePrompt) return;
    await dismissVersionUpdate(updatePrompt.latestVersion);
    setUpdatePrompt(null);
  };
  const viewUpdatePrompt = async () => {
    await closeUpdatePrompt();
    setSupportInitialTab('check');
    navigate('support');
  };

  return (
    <AiOperationOverlayProvider>
      <AppShell
        page={page}
        windowMode={windowMode}
        onNavigate={navigate}
        onWindowToggle={() => void toggleWindow()}
        onRefresh={() => void refresh()}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
      >
        {error && <div className="error-banner">{error}</div>}
        {content}
        {toast && <Toast key={toast.id} message={toast} onClose={() => setToast(null)} />}
        {updatePrompt && <UpdatePrompt content={updatePrompt} onView={() => void viewUpdatePrompt()} onLater={() => void closeUpdatePrompt()} />}
      </AppShell>
    </AiOperationOverlayProvider>
  );
}

function mergeAnalyses(
  local: Record<string, JobAnalysis | undefined>,
  remote: Record<string, JobAnalysis | undefined>
): Record<string, JobAnalysis | undefined> {
  const merged: Record<string, JobAnalysis | undefined> = { ...remote };

  for (const [jobId, analysis] of Object.entries(local)) {
    if (!analysis) continue;
    const remoteAnalysis = remote[jobId];
    if (!remoteAnalysis) {
      merged[jobId] = analysis;
      continue;
    }
    if (analysis.analyzedAt >= remoteAnalysis.analyzedAt) {
      merged[jobId] = analysis;
    }
  }

  return merged;
}
