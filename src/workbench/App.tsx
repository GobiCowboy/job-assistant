import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import type { WorkbenchData, WorkbenchPage } from './types';
import { loadWorkbenchData, saveAiSettings, setCaptureEnabled, setWorkbenchWindowMode } from './services/runtime';
import { CapturePage } from './pages/CapturePage';
import { AnalysisPage } from './pages/AnalysisPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResumePage } from './pages/ResumePage';
import { SettingsPage } from './pages/SettingsPage';
import { Toast, type ToastMessage, type ToastTone } from './components/Toast';

export function App() {
  const [data, setData] = useState<WorkbenchData | null>(null);
  const [page, setPage] = useState<WorkbenchPage>('capture');
  const [windowMode, setWindowMode] = useState<'half' | 'maximized'>('half');
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError('');
      setData(await loadWorkbenchData());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加载工作台失败');
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!data) {
    return <div className="loading-screen">正在加载智聘工作站…{error && <span>{error}</span>}</div>;
  }

  const updateData = (patch: Partial<WorkbenchData>) => setData((current) => current ? { ...current, ...patch } : current);
  const notify = (text: string, tone: ToastTone = 'success') => setToast({ id: Date.now(), text, tone });
  const toggleCapture = async () => {
    const enabled = !data.state.captureEnabled;
    updateData({ state: { ...data.state, captureEnabled: enabled } });
    await setCaptureEnabled(enabled);
  };
  const toggleWindow = async () => {
    const next = windowMode === 'half' ? 'maximized' : 'half';
    setWindowMode(next);
    await setWorkbenchWindowMode(next);
  };

  let content;
  if (page === 'capture') content = <CapturePage data={data} onUpdate={updateData} onCaptureToggle={() => void toggleCapture()} />;
  if (page === 'analysis') content = <AnalysisPage data={data} onUpdate={updateData} onNotify={notify} />;
  if (page === 'profile') content = <ProfilePage profile={data.profile} onSaved={(profile) => updateData({ profile })} onNotify={notify} />;
  if (page === 'resume') content = <ResumePage data={data} onUpdate={updateData} />;
  if (page === 'api') content = <SettingsPage settings={data.settings} onSaved={async (settings) => { const saved = await saveAiSettings(settings); updateData({ settings: saved }); }} onNotify={notify} />;

  return (
    <AppShell page={page} windowMode={windowMode} onNavigate={setPage} onWindowToggle={() => void toggleWindow()} onRefresh={() => void refresh()}>
      {error && <div className="error-banner">{error}</div>}
      {content}
      {toast && <Toast key={toast.id} message={toast} onClose={() => setToast(null)} />}
    </AppShell>
  );
}
