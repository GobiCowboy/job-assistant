import { PlugsConnected, SlidersHorizontal, Wallet } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import type {
  AiProviderProfile,
  AiSettings,
  AiSettingsMode,
  OfficialAiProfile
} from '../../shared/models/job';
import {
  activateAiProfile,
  getAiProfile,
  hasAiProviderConfig,
  normalizeAiSettings,
  OFFICIAL_MODEL_BASE_URL,
  updateAiProfile
} from '../../shared/config/ai';
import { buildEmployeeBillingUrl } from '../../shared/config/billing';
import {
  CustomSettingsPanel,
  OfficialSettingsPanel,
  SettingsConnectionHeader,
  type SettingsTestState
} from '../components/AiSettingsPanels';
import { PageLayout } from '../components/PageLayout';
import type { Notify } from '../components/Toast';
import { testAiConnection } from '../services/runtime';

interface Props {
  settings: AiSettings;
  onSaved: (settings: AiSettings) => Promise<AiSettings>;
  onNotify: Notify;
}

export const OFFICIAL_BILLING_ORIGIN = 'https://billing.gobicowboy.cn';
export const OFFICIAL_MODEL_ORIGIN = 'https://model-api.gobicowboy.cn';

export function SettingsPage({ settings, onSaved, onNotify }: Props) {
  const [local, setLocal] = useState(() => normalizeAiSettings(settings));
  const [activeTab, setActiveTab] = useState<AiSettingsMode>('official');
  const [testing, setTesting] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [dirty, setDirty] = useState(false);
  const localRef = useRef(local);

  useEffect(() => { localRef.current = local; }, [local]);
  useEffect(() => {
    if (!dirty && !testing) setLocal(normalizeAiSettings(settings));
  }, [dirty, settings, testing]);

  const official = getAiProfile(local, 'official') as OfficialAiProfile;
  const custom = getAiProfile(local, 'custom') as AiProviderProfile;
  const visibleProfile = activeTab === 'official' ? official : custom;
  const testState: SettingsTestState = testing
    ? 'testing'
    : incomplete
      ? 'incomplete'
      : visibleProfile.connectionStatus ?? 'untested';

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
      setDirty(false);
      onNotify(activeTab === 'official' ? '求职助手凭证已保存' : '自定义 API 配置已保存');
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
    setTesting(true);
    setIncomplete(false);
    try {
      const tested = await testAiConnection(candidate);
      const saved = await onSaved(tested);
      setLocal(saved);
      setDirty(false);
      const testedOfficial = getAiProfile(saved, 'official') as OfficialAiProfile;
      if (activeTab === 'official' && testedOfficial.remainingCredits === 0) {
        onNotify('连接正常，但求职助手次数已用完，请先购买', 'warning');
      } else {
        onNotify(activeTab === 'official' ? '余额已刷新，连接正常' : '自定义接口连接成功');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '连接测试失败';
      const failed = activateAiProfile(updateAiProfile(local, activeTab, {
        connectionStatus: 'failed',
        lastTestedAt: new Date().toISOString(),
        lastTestError: message
      }), activeTab);
      setLocal(failed);
      setDirty(false);
      await onSaved(failed).catch(() => undefined);
      onNotify(message, 'error');
    } finally {
      setTesting(false);
    }
  };

  const openOfficialPurchase = () => {
    const extId = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '';
    const url = buildEmployeeBillingUrl(OFFICIAL_BILLING_ORIGIN, extId);
    window.open(url, 'job-assistant-billing', 'width=920,height=720');
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== OFFICIAL_BILLING_ORIGIN) return;
      const data = event.data;
      if (!data || data.type !== 'JOB_ASSISTANT_APPLY_OFFICIAL_KEY') return;
      if (typeof data.apiKey !== 'string' || !data.apiKey.startsWith('sk_')) return;
      const next = activateAiProfile(updateAiProfile(localRef.current, 'official', {
        providerId: 'official',
        providerLabel: '求职助手',
        baseUrl: data.baseUrl || OFFICIAL_MODEL_BASE_URL,
        apiKey: data.apiKey,
        model: '',
        connectionStatus: 'untested',
        lastTestedAt: '',
        lastTestError: ''
      }), 'official');
      setLocal(next);
      setActiveTab('official');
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
            const tested = await testAiConnection(saved);
            setLocal(await onSaved(tested));
          }
          onNotify(data.credentialStatus === 'pending'
            ? '使用凭证已保存，付款到账后自动生效'
            : '支付次数已到账，余额已刷新');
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
            <button type="button" role="tab" aria-selected={activeTab === 'official'} className={activeTab === 'official' ? 'is-active' : ''} onClick={() => { setActiveTab('official'); setIncomplete(false); }}>
              <Wallet size={18} />求职助手
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'custom'} className={activeTab === 'custom' ? 'is-active' : ''} onClick={() => { setActiveTab('custom'); setIncomplete(false); }}>
              <SlidersHorizontal size={18} />自定义
            </button>
          </nav>

          <SettingsConnectionHeader profile={visibleProfile} state={testState} mode={activeTab} />

          <div className="settings-scroll">
            {activeTab === 'official' ? (
              <OfficialSettingsPanel
                profile={official}
                showKey={showKey}
                testing={testing}
                onShowKey={() => setShowKey((value) => !value)}
                onKeyChange={(apiKey) => updateProfile('official', { apiKey, baseUrl: OFFICIAL_MODEL_BASE_URL })}
                onPurchase={openOfficialPurchase}
                onSave={() => void save()}
                onRefresh={() => void testConfig()}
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
          {activeTab === 'official' ? (
            <>
              <p>购买后凭证会自动写入本机，职位分析、画像润色和简历生成每次扣 1 次。</p>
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
