import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AiOperationOverlay } from '../../src/workbench/components/AiOperationOverlay';

describe('shared AI operation overlay', () => {
  it('shows the current job and determinate batch progress in a modal layer', () => {
    const html = renderToStaticMarkup(
      <AiOperationOverlay
        overlay={{
          kind: 'analysis',
          title: '正在分析第 3 / 5 个职位',
          progress: { total: 5, done: 2, failed: 1, currentLabel: '高级产品经理' }
        }}
      />
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('正在分析第 3 / 5 个职位');
    expect(html).toContain('高级产品经理');
    expect(html).toContain('已完成 2 / 5');
    expect(html).toContain('40%');
    expect(html).toContain('ai-operation-spinner');
  });

  it('supports resume generation with the same blocking progress behavior', () => {
    const html = renderToStaticMarkup(
      <AiOperationOverlay
        overlay={{
          kind: 'resume',
          title: '正在生成第 2 / 3 份简历',
          progress: { total: 3, done: 1, currentLabel: 'AI 产品经理' }
        }}
      />
    );

    expect(html).toContain('AI 简历生成');
    expect(html).toContain('正在生成第 2 / 3 份简历');
    expect(html).toContain('AI 产品经理');
    expect(html).toContain('33%');
    expect(html).toContain('生成完成前工作台会保持锁定');
  });

  it('provides shared copy for profile polishing and connection tests', () => {
    const profile = renderToStaticMarkup(
      <AiOperationOverlay
        overlay={{
          kind: 'profile',
          title: '正在润色项目经历',
          progress: { total: 1, done: 0, currentLabel: '正在整理事实表达' }
        }}
      />
    );
    const connection = renderToStaticMarkup(
      <AiOperationOverlay
        overlay={{
          kind: 'connection',
          title: '正在测试自定义模型连接',
          progress: { total: 1, done: 0, currentLabel: '正在发送最小测试请求' }
        }}
      />
    );

    expect(profile).toContain('AI 画像润色');
    expect(profile).toContain('润色完成前工作台会保持锁定');
    expect(connection).toContain('AI 连接测试');
    expect(connection).toContain('测试完成前工作台会保持锁定');
  });

  it('renders one shared exit control for cancellable AI operations', () => {
    const html = renderToStaticMarkup(
      <AiOperationOverlay
        overlay={{
          kind: 'analysis',
          title: '正在分析当前职位',
          progress: { total: 1, done: 0, currentLabel: '产品经理' },
          onCancel: () => undefined
        }}
      />
    );

    expect(html).toContain('停止等待并退出');
    expect(html).toContain('ai-operation-cancel');
  });
});
