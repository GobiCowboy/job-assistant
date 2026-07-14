import { CheckCircle, Cloud, Cpu, Eye, EyeSlash, FloppyDisk, PlugsConnected, SlidersHorizontal, Stack, WarningCircle } from '@phosphor-icons/react';
import { useState, type ComponentType } from 'react';
import type { AiSettings } from '../../shared/models/job';
import { PageLayout } from '../components/PageLayout';
import type { Notify } from '../components/Toast';
import { testAiConnection } from '../services/runtime';

interface Props { settings: AiSettings; onSaved: (settings: AiSettings) => void | Promise<void>; onNotify: Notify; }
type TestState = 'idle' | 'testing' | 'success' | 'failed' | 'incomplete';

const PROVIDERS: Array<{ id: string; label: string; baseUrl: string; model: string; icon: ComponentType<{ size?: number }> }> = [
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', icon: Cpu },
  { id: 'siliconflow', label: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: '', icon: Stack },
  { id: 'bailian', label: '百炼', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: '', icon: Cloud },
  { id: 'custom', label: '自定义', baseUrl: '', model: '', icon: SlidersHorizontal }
];

export function SettingsPage({ settings, onSaved, onNotify }: Props) {
  const [local, setLocal] = useState(settings);
  const [showKey, setShowKey] = useState(false);
  const [testState, setTestState] = useState<TestState>('idle');
  const update = (patch: Partial<AiSettings>) => { setLocal((current) => ({ ...current, ...patch })); setTestState('idle'); };
  const chooseProvider = (provider: typeof PROVIDERS[number]) => update({ providerId: provider.id, providerLabel: provider.label, baseUrl: provider.baseUrl, model: provider.model });
  const save = async () => {
    try {
      await onSaved(local);
      onNotify('API 配置已保存');
    } catch (cause) {
      onNotify(cause instanceof Error ? cause.message : 'API 配置保存失败', 'error');
    }
  };
  const testConfig = async () => {
    if (!local.providerId.trim() || !local.baseUrl.trim() || !local.model.trim() || !local.apiKey.trim()) {
      setTestState('incomplete');
      onNotify('请先补全连接配置', 'warning');
      return;
    }
    setTestState('testing');
    try {
      await testAiConnection(local);
      setTestState('success');
      onNotify('连接测试成功');
    } catch (cause) {
      setTestState('failed');
      onNotify(cause instanceof Error ? cause.message : '连接测试失败', 'error');
    }
  };

  return (
    <PageLayout
      title="API 设置"
      className="settings-page"
      actions={(
        <button className="button button-primary" onClick={() => void save()}>
          <FloppyDisk size={16} />保存设置
        </button>
      )}
    >
      <div className="settings-layout">
        <section className="surface settings-form">
          <div className="settings-status">
            <div className="status-icon"><PlugsConnected size={22} /></div>
            <div>
              <span>当前连接</span>
              <strong>{local.providerLabel || '尚未选择供应商'}</strong>
              <small>
                {testState === 'success'
                  ? '模型已响应，可以保存使用'
                  : testState === 'testing'
                    ? '正在请求模型响应'
                    : testState === 'failed'
                      ? '连接失败，请检查配置'
                      : testState === 'incomplete'
                        ? '仍有必填项未完成'
                        : local.apiKey
                          ? '已配置，等待测试'
                          : '尚未配置 API Key'}
              </small>
            </div>
            <ConnectionState state={testState} configured={Boolean(local.apiKey)} />
          </div>
          <div className="settings-scroll">
            <fieldset className="provider-section">
              <legend>选择供应商</legend>
              <div className="provider-grid">
                {PROVIDERS.map((provider) => {
                  const Icon = provider.icon;
                  return (
                    <button
                      type="button"
                      key={provider.id}
                      className={`provider-card ${local.providerId === provider.id ? 'is-selected' : ''}`}
                      onClick={() => chooseProvider(provider)}
                    >
                      <Icon size={20} />
                      <span>{provider.label}</span>
                      {local.providerId === provider.id && <CheckCircle size={16} weight="fill" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="settings-fields">
              <Field label="Base URL" value={local.baseUrl} onChange={(baseUrl) => update({ baseUrl })} placeholder="https://api.example.com/v1" />
              <Field label="模型名称" value={local.model} onChange={(model) => update({ model })} placeholder="model-name" />
              <label>
                <span>API Key</span>
                <div className="secret-input">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={local.apiKey}
                    onChange={(event) => update({ apiKey: event.target.value })}
                    placeholder="输入密钥"
                  />
                  <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? '隐藏密钥' : '显示密钥'}>
                    {showKey ? <EyeSlash size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            </div>
            <div className="settings-actions">
              <button className="button" disabled={testState === 'testing'} onClick={() => void testConfig()}>
                <PlugsConnected size={16} />{testState === 'testing' ? '正在测试…' : '测试连接'}
              </button>
            </div>
          </div>
        </section>
        <aside className="surface settings-note">
          <div className="note-icon"><PlugsConnected size={22} /></div>
          <h2>连接说明</h2>
          <ul>
            <li>支持 OpenAI 兼容接口</li>
            <li>API Key 仅保存在扩展本地</li>
            <li>未配置时仍可使用采集功能</li>
          </ul>
        </aside>
      </div>
    </PageLayout>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) { return <label><span>{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>; }

function ConnectionState({ state, configured }: { state: TestState; configured: boolean }) {
  if (state === 'success') return <span className="status-pill status-success"><CheckCircle size={13} />连接成功</span>;
  if (state === 'testing') return <span className="status-pill status-muted"><span className="status-dot" />测试中</span>;
  if (state === 'failed') return <span className="status-pill status-warning"><WarningCircle size={13} />连接失败</span>;
  if (state === 'incomplete') return <span className="status-pill status-warning"><WarningCircle size={13} />待补充</span>;
  return <span className="status-pill status-muted"><span className="status-dot" />{configured ? '待检查' : '未配置'}</span>;
}
