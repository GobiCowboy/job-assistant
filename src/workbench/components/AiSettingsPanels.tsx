import {
  ArrowClockwise,
  CheckCircle,
  Cloud,
  Cpu,
  Eye,
  EyeSlash,
  Fingerprint,
  FloppyDisk,
  PlugsConnected,
  ShoppingCart,
  SlidersHorizontal,
  Stack,
  WarningCircle,
  Wallet
} from '@phosphor-icons/react';
import type { ComponentType } from 'react';
import type {
  AiConnectionStatus,
  AiProviderProfile,
  AiSettingsMode,
  OfficialAiProfile
} from '../../shared/models/job';

export type SettingsTestState = AiConnectionStatus | 'testing' | 'incomplete';

const CUSTOM_PROVIDERS: Array<{
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  icon: ComponentType<{ size?: number }>;
}> = [
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-v4-flash', icon: Cpu },
  { id: 'bailian', label: '百炼', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: '', icon: Cloud },
  { id: 'siliconflow', label: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: '', icon: Stack },
  { id: 'custom', label: '其他兼容接口', baseUrl: '', model: '', icon: SlidersHorizontal }
];

export function OfficialSettingsPanel({
  profile,
  showKey,
  testing,
  refreshing,
  onShowKey,
  onKeyChange,
  onPurchase,
  onSave,
  onRefresh,
  onTest
}: {
  profile: OfficialAiProfile;
  showKey: boolean;
  testing: boolean;
  refreshing: boolean;
  onShowKey: () => void;
  onKeyChange: (value: string) => void;
  onPurchase: () => void;
  onSave: () => void;
  onRefresh: () => void;
  onTest: () => void;
}) {
  const exhausted = profile.remainingCredits === 0;
  const lowBalance = typeof profile.remainingCredits === 'number' && profile.remainingCredits > 0 && profile.remainingCredits <= 5;
  return (
    <div className="official-settings-panel">
      <section className={`credit-card ${exhausted ? 'is-exhausted' : lowBalance ? 'is-low' : ''}`}>
        <div>
          <span>剩余可用次数</span>
          <strong>{profile.remainingCredits ?? '—'}<small> 次</small></strong>
          <p>{exhausted ? '次数已用完，购买后原凭证会自动续充。' : '每次业务调用完成后自动更新，再次购买会续充当前钱包。'}</p>
        </div>
        <Wallet size={42} weight="duotone" />
        <button
          className="button credit-refresh-button"
          type="button"
          disabled={refreshing || testing || !profile.apiKey}
          onClick={onRefresh}
        >
          <ArrowClockwise size={15} />{refreshing ? '刷新中…' : '刷新次数'}
        </button>
      </section>

      {exhausted && (
        <div className="credit-warning"><WarningCircle size={18} weight="fill" />求职助手次数已用完，继续分析前请先购买。</div>
      )}
      {lowBalance && (
        <div className="credit-warning"><WarningCircle size={18} />仅剩 {profile.remainingCredits} 次，建议提前购买，避免批量分析中断。</div>
      )}

      <div className="account-facts">
        <AccountFact label="匿名账户" value={profile.accountId || '连接后生成'} icon={Fingerprint} />
        <AccountFact label="凭证标识" value={profile.keyPrefix ? `${profile.keyPrefix}…` : '尚未识别'} icon={PlugsConnected} />
        <AccountFact label="余额更新时间" value={formatTime(profile.creditsUpdatedAt)} icon={ArrowClockwise} />
      </div>

      <label className="settings-key-field">
        <span>使用凭证</span>
        <div className="secret-input">
          <input type={showKey ? 'text' : 'password'} value={profile.apiKey} onChange={(event) => onKeyChange(event.target.value)} placeholder="购买后自动写入，也可手动粘贴" />
          <button type="button" onClick={onShowKey} aria-label={showKey ? '隐藏密钥' : '显示密钥'}>{showKey ? <EyeSlash size={17} /> : <Eye size={17} />}</button>
        </div>
      </label>

      <div className="settings-actions official-actions">
        <button className="button button-primary" type="button" onClick={onSave}><FloppyDisk size={17} />保存并启用</button>
        <button className="button button-primary" type="button" onClick={onPurchase}><ShoppingCart size={17} />购买</button>
        <button className="button" type="button" disabled={testing || refreshing || !profile.apiKey} onClick={onTest}><PlugsConnected size={17} />{testing ? '正在测试…' : '测试连接'}</button>
      </div>
    </div>
  );
}

export function CustomSettingsPanel({ profile, showKey, testing, onShowKey, onChange, onSave, onTest }: {
  profile: AiProviderProfile;
  showKey: boolean;
  testing: boolean;
  onShowKey: () => void;
  onChange: (patch: Partial<AiProviderProfile>) => void;
  onSave: () => void;
  onTest: () => void;
}) {
  return (
    <div className="custom-settings-panel">
      <fieldset className="provider-section">
        <legend>选择供应商</legend>
        <div className="provider-grid">
          {CUSTOM_PROVIDERS.map((provider) => {
            const Icon = provider.icon;
            return (
              <button type="button" key={provider.id} className={`provider-card ${profile.providerId === provider.id ? 'is-selected' : ''}`} onClick={() => onChange({ providerId: provider.id, providerLabel: provider.label, baseUrl: provider.baseUrl, model: provider.model })}>
                <Icon size={20} /><span>{provider.label}</span>{profile.providerId === provider.id && <CheckCircle size={16} weight="fill" />}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="settings-fields">
        <Field label="Base URL" value={profile.baseUrl} onChange={(baseUrl) => onChange({ baseUrl })} placeholder="https://api.example.com/v1" />
        <Field label="模型名称" value={profile.model} onChange={(model) => onChange({ model })} placeholder="model-name" />
        <label>
          <span>API Key</span>
          <div className="secret-input">
            <input type={showKey ? 'text' : 'password'} value={profile.apiKey} onChange={(event) => onChange({ apiKey: event.target.value })} placeholder="输入自己的 API Key" />
            <button type="button" onClick={onShowKey} aria-label={showKey ? '隐藏密钥' : '显示密钥'}>{showKey ? <EyeSlash size={17} /> : <Eye size={17} />}</button>
          </div>
        </label>
      </div>
      <div className="settings-actions">
        <button className="button button-primary" type="button" onClick={onSave}><FloppyDisk size={17} />保存并启用</button>
        <button className="button" type="button" disabled={testing} onClick={onTest}><PlugsConnected size={17} />{testing ? '正在测试…' : '测试连接'}</button>
      </div>
    </div>
  );
}

export function SettingsConnectionHeader({
  profile,
  state,
  mode,
  activeMode,
  activeLabel
}: {
  profile: AiProviderProfile;
  state: SettingsTestState;
  mode: AiSettingsMode;
  activeMode: AiSettingsMode;
  activeLabel: string;
}) {
  const panelLabel = mode === 'official' ? '求职助手官方服务' : `自定义模型-${profile.providerLabel || '未命名模型'}`;
  const inactive = mode !== activeMode;
  return (
    <div className="settings-status">
      <div className="status-icon">{mode === 'official' ? <Wallet size={22} /> : <PlugsConnected size={22} />}</div>
      <div>
        <span>{inactive ? '当前面板（未启用）' : '当前面板（生效中）'}</span>
        <strong>{panelLabel}</strong>
        <small>{profile.lastTestedAt ? `上次测试 ${formatTime(profile.lastTestedAt)}` : '尚未测试连接'}</small>
        <small className="mode-hint">
          {inactive ? `当前生效：${activeLabel}` : '当前分析、润色和简历生成都会使用这组配置'}
        </small>
      </div>
      <ConnectionState state={state} configured={Boolean(profile.apiKey)} />
    </div>
  );
}

function ConnectionState({ state, configured }: { state: SettingsTestState; configured: boolean }) {
  if (state === 'success') return <span className="status-pill status-success"><CheckCircle size={13} />已测试</span>;
  if (state === 'testing') return <span className="status-pill status-muted"><span className="status-dot" />测试中</span>;
  if (state === 'failed') return <span className="status-pill status-warning"><WarningCircle size={13} />测试失败</span>;
  if (state === 'incomplete') return <span className="status-pill status-warning"><WarningCircle size={13} />待补充</span>;
  return <span className="status-pill status-muted"><span className="status-dot" />{configured ? '待测试' : '未配置'}</span>;
}

function AccountFact({ label, value, icon: Icon }: { label: string; value: string; icon: ComponentType<{ size?: number }> }) {
  return <div><Icon size={17} /><span>{label}</span><strong title={value}>{value}</strong></div>;
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label><span>{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}

function formatTime(value?: string): string {
  if (!value) return '尚未更新';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '尚未更新';
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
}
