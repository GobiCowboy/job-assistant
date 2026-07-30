import { PlugsConnected, SlidersHorizontal, Wallet } from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AiProviderProfile,
  AiSettings,
  AiSettingsMode,
  OfficialAiProfile
} from '../../shared/models/job';
import {
  activateAiProfile,
  getActiveAiMode,
  getAiModeDisplayLabel,
  getAiProfile,
  hasAiProviderConfig,
  normalizeAiSettings,
  updateAiProfile
} from '../../shared/config/ai';
import { buildEmployeeBillingUrl } from '../../shared/config/billing';
import { OFFICIAL_BILLING_ORIGIN, OFFICIAL_MODEL_BASE_URL, OFFICIAL_MODEL_ORIGIN } from '../../shared/config/endpoints';
import {
  CustomSettingsPanel,
  OfficialSettingsPanel,
  SettingsConnectionHeader,
  type SettingsTestState
} from '../components/AiSettingsPanels';
import { useAiOperationOverlay } from '../components/AiOperationOverlay';
import { PageLayout } from '../components/PageLayout';
import type { Notify } from '../components/Toast';
import { isAbortError, refreshOfficialWallet, testAiConnection } from '../services/runtime';

interface Props {
  settings: AiSettings;
  onSaved: (settings: AiSettings) => Promise<AiSettings>;
  onNotify: Notify;
}

export function SettingsPage({ settings, onSaved, onNotify }: Props) {
  const [local, setLocal] = useState(() => normalizeAiSettings(settings));
  const [activeTab, setActiveTab] = useState<AiSettingsMode>(() => getActiveAiMode(settings));
  const [testing, setTesting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [dirty, setDirty] = useState(false);
  const localRef = useRef(local);
  const syncedModeRef = useRef<AiSettingsMode>(getActiveAiMode(settings));
  const purchasePollTimerRef = useRef<number | null>(null);
  const purchasePollBusyRef = useRef(false);
  const purchaseBaselineCreditsRef = useRef<number | undefined>(undefined);
  const purchasePollStartedAtRef = useRef(0);
  const testAbortControllerRef = useRef<AbortController | null>(null);
  const stopConnectionTest = useCallback(() => testAbortControllerRef.current?.abort(), []);

  useEffect(() => { localRef.current = local; }, [local]);
  useEffect(() => () => {
    if (purchasePollTimerRef.current !== null) {
      window.clearInterval(purchasePollTimerRef.current);
    }
  }, []);
  useEffect(() => {
    if (!dirty && !testing) {
      const normalized = normalizeAiSettings(settings);
      const nextMode = getActiveAiMode(normalized);
      setLocal(normalized);
      if (nextMode !== syncedModeRef.current) {
        setActiveTab(nextMode);
      }
      syncedModeRef.current = nextMode;
    }
  }, [dirty, settings, testing]);

  const official = getAiProfile(local, 'official') as OfficialAiProfile;
  const custom = getAiProfile(local, 'custom') as AiProviderProfile;
  const effectiveMode = getActiveAiMode(local);
  const visibleProfile = activeTab === 'official' ? official : custom;
  const testState: SettingsTestState = testing
    ? 'testing'
    : incomplete
      ? 'incomplete'
      : visibleProfile.connectionStatus ?? 'untested';
  useAiOperationOverlay({
    active: testing,
    kind: 'connection',
    title: activeTab === 'official' ? '正在验证求职助手连接' : '正在测试自定义模型连接',
    progress: {
      total: 1,
      done: 0,
      currentLabel: activeTab === 'official'
        ? '正在验证服务凭证和钱包状态'
        : `正在向「${custom.providerLabel || '自定义模型'}」发送最小测试请求`
    },
    onCancel: stopConnectionTest
  });

  const updateProfile = (mode: AiSettingsMode, patch: Partial<OfficialAiProfile>) => {
    setLocal((current) => updateAiProfile(current, mode, {
      ...patch,
      connectionStatus: 'untested',
      lastTestedAt: '',
      lastTestError: ''
    }));
    setDirty(true);
    setIncomplete(false);
  };

  const save = async () => {
    try {
      const saved = await onSaved(activateAiProfile(local, activeTab));
      setLocal(saved);
      syncedModeRef.current = getActiveAiMode(saved);
      setDirty(false);
      onNotify(activeTab === 'official' ? '求职助手配置已保存并启用' : '自定义模型配置已保存并启用');
    } catch (cause) {
      onNotify(cause instanceof Error ? cause.message : 'API 配置保存失败', 'error');
    }
  };

  const testConfig = async () => {
    const candidate = activateAiProfile(local, activeTab);
    if (!hasAiProviderConfig(candidate)) {
      setIncomplete(true);
      onNotify(activeTab === 'official' ? '请先购买或填入使用凭证' : '请补全 Base URL、模型和 API Key', 'warning');
      return;
    }
    const abortController = new AbortController();
    testAbortControllerRef.current = abortController;
    setTesting(true);
    setIncomplete(false);
    try {
      const tested = await testAiConnection(local, activeTab, { signal: abortController.signal });
      const saved = await onSaved(tested);
      setLocal(saved);
      syncedModeRef.current = getActiveAiMode(saved);
      setDirty(false);
      const testedOfficial = getAiProfile(saved, 'official') as OfficialAiProfile;
      if (activeTab === 'official' && testedOfficial.remainingCredits === 0) {
        onNotify('连接正常，但求职助手次数已用完，请先购买', 'warning');
      } else {
        onNotify(activeTab === 'official' ? '余额已刷新，连接正常' : '自定义接口连接成功');
      }
    } catch (cause) {
      if (isAbortError(cause)) {
        onNotify('已停止连接测试。', 'warning');
        return;
      }
      const message = cause instanceof Error ? cause.message : '连接测试失败';
      const failed = updateAiProfile(local, activeTab, {
        connectionStatus: 'failed',
        lastTestedAt: new Date().toISOString(),
        lastTestError: message
      });
      setLocal(failed);
      setDirty(false);
      await onSaved(failed).catch(() => undefined);
      onNotify(message, 'error');
    } finally {
      if (testAbortControllerRef.current === abortController) testAbortControllerRef.current = null;
      setTesting(false);
    }
  };

  const refreshBalance = async () => {
    setRefreshing(true);
    try {
      const refreshed = await refreshOfficialWallet(local);
      setLocal(refreshed);
      syncedModeRef.current = getActiveAiMode(refreshed);
      setDirty(false);
      onNotify('求职助手余额已刷新');
    } catch (cause) {
      onNotify(cause instanceof Error ? cause.message : '求职助手余额刷新失败', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const stopPurchasePolling = () => {
    if (purchasePollTimerRef.current !== null) {
      window.clearInterval(purchasePollTimerRef.current);
      purchasePollTimerRef.current = null;
    }
    purchasePollBusyRef.current = false;
  };

  const pollPurchasedCredits = async () => {
    if (purchasePollBusyRef.current) return;
    if (Date.now() - purchasePollStartedAtRef.current > 120_000) {
      stopPurchasePolling();
      return;
    }

    const currentOfficial = getAiProfile(localRef.current, 'official') as OfficialAiProfile;
    if (!currentOfficial.apiKey) return;

    purchasePollBusyRef.current = true;
    try {
      const refreshed = await refreshOfficialWallet(localRef.current);
      localRef.current = refreshed;
      setLocal(refreshed);
      syncedModeRef.current = getActiveAiMode(refreshed);
      setDirty(false);
      const refreshedOfficial = getAiProfile(refreshed, 'official') as OfficialAiProfile;
      const baseline = purchaseBaselineCreditsRef.current;
      if (hasPurchasedCreditsArrived(baseline, refreshedOfficial.remainingCredits)) {
        stopPurchasePolling();
        onNotify(`购买已到账，当前剩余 ${refreshedOfficial.remainingCredits} 次`);
      }
    } catch {
      // 支付回调和凭证写入可能尚未完成，轮询窗口内继续等待。
    } finally {
      purchasePollBusyRef.current = false;
    }
  };

  const startPurchasePolling = () => {
    stopPurchasePolling();
    const currentOfficial = getAiProfile(localRef.current, 'official') as OfficialAiProfile;
    purchaseBaselineCreditsRef.current = currentOfficial.remainingCredits;
    purchasePollStartedAtRef.current = Date.now();
    purchasePollTimerRef.current = window.setInterval(() => {
      void pollPurchasedCredits();
    }, 2_000);
  };

  const openOfficialPurchase = () => {
    const extId = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '';
    const url = buildEmployeeBillingUrl(OFFICIAL_BILLING_ORIGIN, extId);
    window.open(url, 'job-assistant-billing', 'width=920,height=720');
    startPurchasePolling();
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== OFFICIAL_BILLING_ORIGIN) return;
      const data = event.data;
      if (!data || data.type !== 'JOB_ASSISTANT_APPLY_OFFICIAL_KEY') return;
      if (typeof data.apiKey !== 'string' || !data.apiKey.startsWith('sk_')) return;
      const next = updateAiProfile(localRef.current, 'official', {
        providerId: 'official',
        providerLabel: '求职助手',
        baseUrl: data.baseUrl || OFFICIAL_MODEL_BASE_URL,
        apiKey: data.apiKey,
        model: '',
        connectionStatus: 'untested',
        lastTestedAt: '',
        lastTestError: ''
      });
      setLocal(next);
      setDirty(false);
      void (async () => {
        try {
          const saved = await onSaved(next);
          if (event.source && typeof data.deliveryId === 'string') {
            (event.source as WindowProxy).postMessage({
              type: 'JOB_ASSISTANT_CREDENTIAL_APPLIED',
              deliveryId: data.deliveryId,
              ok: true
            }, event.origin);
          }
          if (data.credentialStatus === 'paid') {
            const tested = await testAiConnection(saved, 'official');
            const paid = await onSaved(tested);
            localRef.current = paid;
            setLocal(paid);
            stopPurchasePolling();
          }
          onNotify(data.credentialStatus === 'pending'
            ? '官方凭证已保存到本机'
            : '支付次数已到账');
        } catch (cause) {
          if (event.source && typeof data.deliveryId === 'string') {
            (event.source as WindowProxy).postMessage({
              type: 'JOB_ASSISTANT_CREDENTIAL_APPLIED',
              deliveryId: data.deliveryId,
              ok: false
            }, event.origin);
          }
          onNotify(cause instanceof Error ? cause.message : '写入凭证失败', 'error');
        }
      })();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onNotify, onSaved]);

  return (
    <PageLayout title="API 设置" className="settings-page">
      <div className="settings-layout">
        <section className="surface settings-form">
          <nav className="settings-mode-tabs" role="tablist" aria-label="API 模式">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'official'}
              className={`${activeTab === 'official' ? 'is-active' : ''} ${effectiveMode === 'official' ? 'is-enabled' : ''}`.trim()}
              onClick={() => { setActiveTab('official'); setIncomplete(false); }}
            >
              <Wallet size={18} />求职助手
              {effectiveMode === 'official' && <small className="mode-badge">当前生效</small>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'custom'}
              className={`${activeTab === 'custom' ? 'is-active' : ''} ${effectiveMode === 'custom' ? 'is-enabled' : ''}`.trim()}
              onClick={() => { setActiveTab('custom'); setIncomplete(false); }}
            >
              <SlidersHorizontal size={18} />自定义
              {effectiveMode === 'custom' && <small className="mode-badge">当前生效</small>}
            </button>
          </nav>

          <SettingsConnectionHeader
            profile={visibleProfile}
            state={testState}
            mode={activeTab}
            activeMode={effectiveMode}
            activeLabel={getAiModeDisplayLabel(local, effectiveMode)}
          />

          <div className="settings-scroll">
            {activeTab === 'official' ? (
              <OfficialSettingsPanel
                profile={official}
                showKey={showKey}
                testing={testing}
                refreshing={refreshing}
                onShowKey={() => setShowKey((value) => !value)}
                onKeyChange={(apiKey) => updateProfile('official', { apiKey, baseUrl: OFFICIAL_MODEL_BASE_URL })}
                onPurchase={openOfficialPurchase}
                onSave={() => void save()}
                onRefresh={() => void refreshBalance()}
                onTest={() => void testConfig()}
              />
            ) : (
              <CustomSettingsPanel
                profile={custom}
                showKey={showKey}
                testing={testing}
                onShowKey={() => setShowKey((value) => !value)}
                onChange={(patch) => updateProfile('custom', patch)}
                onSave={() => void save()}
                onTest={() => void testConfig()}
              />
            )}
          </div>
        </section>

        <aside className="surface settings-note">
          <div className="note-icon">{activeTab === 'official' ? <Wallet size={22} /> : <PlugsConnected size={22} />}</div>
          <h2>{activeTab === 'official' ? '按次使用' : '自带模型'}</h2>
          <div className="active-mode-note">
            <strong>当前实际使用</strong>
            <p>{getAiModeDisplayLabel(local, effectiveMode)}</p>
          </div>
          {activeTab === 'official' ? (
            <>
              <p>购买后凭证会自动写入本机，职位分析和画像润色各扣 1 次，生成一份简历扣 3 次。</p>
              <p>模型和提示词由服务器统一管理，客户端无需配置 Base URL 或模型名称。</p>
            </>
          ) : (
            <>
              <p>适合已有 DeepSeek、百炼或其他 OpenAI 兼容接口的用户。</p>
              <p>自定义 Key 只保存在扩展本地，不会发送给 Billing。</p>
            </>
          )}
          <div className="security-note">
            <strong>隐私说明</strong>
            <p>只有主动执行 AI 功能时才发送对应职位、画像或简历字段。</p>
          </div>
        </aside>
      </div>
    </PageLayout>
  );
}

export function hasPurchasedCreditsArrived(
  baseline: number | undefined,
  current: number | undefined
): boolean {
  return typeof current === 'number' && (baseline === undefined || current > baseline);
}
