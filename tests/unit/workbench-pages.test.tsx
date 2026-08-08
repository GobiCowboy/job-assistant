import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { AiOperationOverlayProvider } from '../../src/workbench/components/AiOperationOverlay';
import { AnalysisPage } from '../../src/workbench/pages/AnalysisPage';
import { ResumePage } from '../../src/workbench/pages/ResumePage';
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
    expect(html).toContain('analysis-current-action');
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
    expect(html).not.toContain('checked=""');
  });
});
