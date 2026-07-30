import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OfficialSettingsPanel, SettingsConnectionHeader } from '../../src/workbench/components/AiSettingsPanels';
import { hasPurchasedCreditsArrived } from '../../src/workbench/pages/SettingsPage';
import type { AiProviderProfile, OfficialAiProfile } from '../../src/shared/models/job';

describe('SettingsConnectionHeader', () => {
  it('shows the active configuration when the opened tab is in use', () => {
    const html = renderToStaticMarkup(
      <SettingsConnectionHeader
        profile={createProfile()}
        state="success"
        mode="custom"
        activeMode="custom"
        activeLabel="DeepSeek"
      />
    );

    expect(html).toContain('当前面板（生效中）');
    expect(html).toContain('当前分析、润色和简历生成都会使用这组配置');
    expect(html).toContain('自定义模型-DeepSeek');
  });

  it('warns when the opened tab is saved but not currently enabled', () => {
    const html = renderToStaticMarkup(
      <SettingsConnectionHeader
        profile={createProfile()}
        state="untested"
        mode="custom"
        activeMode="official"
        activeLabel="求职助手官方服务"
      />
    );

    expect(html).toContain('当前面板（未启用）');
    expect(html).toContain('当前生效：求职助手官方服务');
  });

  it('offers separate official wallet refresh and connection test actions', () => {
    const html = renderToStaticMarkup(
      <OfficialSettingsPanel
        profile={createOfficialProfile()}
        showKey={false}
        testing={false}
        refreshing={false}
        onShowKey={() => undefined}
        onKeyChange={() => undefined}
        onPurchase={() => undefined}
        onSave={() => undefined}
        onRefresh={() => undefined}
        onTest={() => undefined}
      />
    );

    expect(html).toContain('刷新次数');
    expect(html).toContain('测试连接');
    expect(html).toContain('保存并启用');
    expect(html).toContain('购买</button>');
    expect(html).not.toContain('购买更多次数');
    expect(html.indexOf('保存并启用')).toBeLessThan(html.indexOf('购买</button>'));
    expect(html.indexOf('credit-refresh-button')).toBeLessThan(html.indexOf('settings-actions official-actions'));
    expect(html).toMatch(/button button-primary[^>]*>[\s\S]*?保存并启用/);
    expect(html).toMatch(/button button-primary[^>]*>[\s\S]*?购买<\/button>/);
  });
});

describe('purchase credit refresh', () => {
  it('detects a newly delivered or increased wallet balance', () => {
    expect(hasPurchasedCreditsArrived(undefined, 100)).toBe(true);
    expect(hasPurchasedCreditsArrived(100, 200)).toBe(true);
    expect(hasPurchasedCreditsArrived(100, 100)).toBe(false);
    expect(hasPurchasedCreditsArrived(100, undefined)).toBe(false);
  });
});

function createProfile(): AiProviderProfile {
  return {
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-custom',
    model: 'deepseek-v4-flash',
    connectionStatus: 'success',
    lastTestedAt: '2026-07-18T09:00:00.000Z'
  };
}

function createOfficialProfile(): OfficialAiProfile {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: 'https://model.example.invalid/v1',
    apiKey: 'sk_official',
    model: '',
    connectionStatus: 'success',
    remainingCredits: 196
  };
}
