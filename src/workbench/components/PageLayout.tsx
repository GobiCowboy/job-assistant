import type { ReactNode } from 'react';

interface PageLayoutProps {
  /** 页面标题 */
  title: string;
  /** 是否隐藏统一页面标题栏 */
  hideHeader?: boolean;
  /** 标题右侧主操作（导出、批量分析等） */
  actions?: ReactNode;
  /** 标题下方控制条（开关、筛选、指标等） */
  toolbar?: ReactNode;
  /** 控制条布局：单栏或 1:1 双栏 */
  toolbarLayout?: 'single' | 'split';
  /** 主内容区 */
  children: ReactNode;
  /** 页面业务 class，如 capture-page / analysis-page */
  className?: string;
}

/**
 * 工作台统一页骨架：
 * 紧凑标题栏 → 可选控制条 → 主内容（表格 / 双栏等）
 */
export function PageLayout({
  title,
  hideHeader = false,
  actions,
  toolbar,
  toolbarLayout = 'single',
  children,
  className = ''
}: PageLayoutProps) {
  return (
    <div className={`workbench-page page-layout ${toolbar ? 'has-toolbar' : ''} ${className}`.trim()}>
      {!hideHeader && <header className="page-header page-header-compact">
        <h1>{title}</h1>
        {actions ? <div className="page-actions">{actions}</div> : null}
      </header>}

      {toolbar ? (
        <div className={`page-toolbar ${toolbarLayout === 'split' ? 'is-split' : ''}`.trim()}>
          {toolbar}
        </div>
      ) : null}

      <div className="page-body">{children}</div>
    </div>
  );
}

/** 控制条内白底面板（开关组、筛选条等） */
export function ToolbarPanel({
  children,
  className = '',
  ariaLabel
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <section className={`toolbar-panel ${className}`.trim()} aria-label={ariaLabel}>
      {children}
    </section>
  );
}

/** 控制条内指标条（三列统计） */
export function ToolbarMetrics({ children }: { children: ReactNode }) {
  return <div className="toolbar-metrics">{children}</div>;
}

export function MetricItem({
  label,
  value,
  hint,
  emphasis = false
}: {
  label: string;
  value: number | string;
  hint: string;
  emphasis?: boolean;
}) {
  return (
    <div className={`metric-item ${emphasis ? 'is-emphasis' : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  );
}
