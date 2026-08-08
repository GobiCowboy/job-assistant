import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { AiOperationOverlayProvider } from '../../src/workbench/components/AiOperationOverlay';
import { AnalysisPage } from '../../src/workbench/pages/AnalysisPage';
import { HelpPage } from '../../src/workbench/pages/HelpPage';
import { ResumePage } from '../../src/workbench/pages/ResumePage';
import { UpdatesPage } from '../../src/workbench/pages/UpdatesPage';
import { SupportCenterPage } from '../../src/workbench/pages/SupportCenterPage';
import { getBundledVersionContent } from '../../src/shared/services/version-content';
import { createMockWorkbenchData } from '../../src/workbench/services/mock';

function renderWorkbench(element: ReactElement) {
  return renderToStaticMarkup(
    <AiOperationOverlayProvider>{element}</AiOperationOverlayProvider>
  );
}

describe('workbench action hierarchy', () => {
  it('keeps batch analysis next to selection and demotes current-job analysis', () => {
    const data = createMockWorkbenchData();
    const html = renderWorkbench(
      <AnalysisPage data={data} onUpdate={() => undefined} onNotify={() => undefined} />
    );

    expect(html).toContain('分析已选职位（0）');
    expect(html).toContain('分析此职位');
    expect(html).toContain('button-accent');
    expect(html).not.toContain('分析当前职位');
    expect(html.match(/class="button button-primary"/g)).toHaveLength(1);
  });

  it('starts the resume workbench with no jobs selected', () => {
    const data = createMockWorkbenchData();
    const html = renderWorkbench(
      <ResumePage data={data} onUpdate={() => undefined} onNotify={() => undefined} />
    );

    expect(html).toContain('0/2');
    expect(html).toContain('>全选<');
    expect(html).toContain('发送已选岗位：打开 0 个岗位');
    expect(html).not.toContain('resume-target-row');
    expect(html).not.toContain('checked=""');
  });

  it('keeps help, latest news, and update check as three separate capabilities', () => {
    const helpHtml = renderWorkbench(<HelpPage />);
    const updatesHtml = renderWorkbench(<UpdatesPage onNotify={() => undefined} onCheck={async () => { throw new Error('not used'); }} initialTab="check" />);

    expect(helpHtml).toContain('帮助目录');
    expect(helpHtml).toContain('快速开始');
    expect(updatesHtml).toContain('最新动态');
    expect(updatesHtml).toContain('检查更新');
    expect(updatesHtml).toContain('发现新版本 v0.2.0');
    expect(updatesHtml).toContain('0.2.0');
  });

  it('groups help, updates, and feedback in one support center', () => {
    const html = renderWorkbench(
      <SupportCenterPage
        versionContent={getBundledVersionContent()}
        onCheck={async () => getBundledVersionContent()}
        onNotify={() => undefined}
        initialTab="feedback"
      />
    );

    expect(html).toContain('使用帮助');
    expect(html).toContain('最新动态');
    expect(html).toContain('检查更新');
    expect(html).toContain('意见反馈');
    expect(html).toContain('功能建议');
    expect(html).toContain('问题反馈');
    expect(html).toContain('反馈入口：GitHub Issues');
    expect(html).toContain('打开反馈入口');
  });
});
