import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppShell } from '../../src/workbench/components/AppShell';

describe('workbench sidebar navigation', () => {
  it('keeps profile and API settings in the main navigation', () => {
    const html = renderToStaticMarkup(
      <AppShell
        page="capture"
        windowMode="half"
        onNavigate={() => undefined}
        onWindowToggle={() => undefined}
        onRefresh={() => undefined}
      >
        <div />
      </AppShell>
    );

    expect(html.indexOf('简历工作台')).toBeLessThan(html.indexOf('个人画像'));
    expect(html.indexOf('个人画像')).toBeLessThan(html.indexOf('使用帮助'));
    expect(html.indexOf('API 设置')).toBeLessThan(html.indexOf('使用帮助'));
  });

  it('keeps only help and updates in the sidebar bottom area', () => {
    const html = renderToStaticMarkup(
      <AppShell
        page="updates"
        windowMode="half"
        onNavigate={() => undefined}
        onWindowToggle={() => undefined}
        onRefresh={() => undefined}
      >
        <div />
      </AppShell>
    );

    const bottom = html.match(/<div class="sidebar-bottom"[\s\S]*?<\/div>\s*<\/aside>/)?.[0] ?? '';
    expect(bottom).toContain('使用帮助');
    expect(bottom).toContain('版本更新');
    expect(bottom).not.toContain('个人画像');
    expect(bottom).not.toContain('API 设置');
  });
});
