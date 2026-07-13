import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import type { WorkbenchData, WorkbenchPage } from './types';
import { loadWorkbenchData, saveAiSettings, setCaptureEnabled, setWorkbenchWindowMode } from './services/runtime';
import { CapturePage } from './pages/CapturePage';
import { AnalysisPage } from './pages/AnalysisPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResumePage } from './pages/ResumePage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [data, setData] = useState<WorkbenchData | null>(null);
  const [page, setPage] = useState<WorkbenchPage>('capture');
  const [windowMode, setWindowMode] = useState<'half' | 'maximized'>('half');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      setData(await loadWorkbenchData());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加载工作台失败');
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  if (!data) {
    return <div className="loading-screen">正在加载智聘工作站…{error && <span>{error}</span>}</div>;
  }

  const updateData = (patch: Partial<WorkbenchData>) => setData((current) => current ? { ...current, ...patch } : current);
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
  if (page === 'capture') content = <CapturePage data={data} onUpdate={updateData} />;
  if (page === 'analysis') content = <AnalysisPage data={data} onUpdate={updateData} />;
  if (page === 'profile') content = <ProfilePage profile={data.profile} onSaved={(profile) => updateData({ profile })} />;
  if (page === 'resume') content = <ResumePage data={data} onUpdate={updateData} />;
  if (page === 'api') content = <SettingsPage settings={data.settings} onSaved={async (settings) => { updateData({ settings }); await saveAiSettings(settings); }} />;

  return (
    <AppShell page={page} captureEnabled={data.state.captureEnabled} windowMode={windowMode} onNavigate={setPage} onCaptureToggle={() => void toggleCapture()} onWindowToggle={() => void toggleWindow()} onRefresh={() => void refresh()}>
      {error && <div className="error-banner">{error}</div>}
      {content}
    </AppShell>
  );
}
