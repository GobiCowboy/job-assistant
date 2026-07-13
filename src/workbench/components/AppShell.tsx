import {
  ArrowClockwise,
  ArrowsIn,
  ArrowsOut,
  ChartBar,
  Database,
  FileText,
  Gear,
  MagnifyingGlass,
  UserCircle,
  X
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { WorkbenchPage } from '../types';

interface AppShellProps {
  page: WorkbenchPage;
  captureEnabled: boolean;
  windowMode: 'half' | 'maximized';
  onNavigate: (page: WorkbenchPage) => void;
  onCaptureToggle: () => void;
  onWindowToggle: () => void;
  onRefresh: () => void;
  children: ReactNode;
}

export function AppShell(props: AppShellProps) {
  const nav = [
    { id: 'capture' as const, label: '数据采集', icon: Database },
    { id: 'analysis' as const, label: '职位分析', icon: ChartBar },
    { id: 'resume' as const, label: '简历工作台', icon: FileText }
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => props.onNavigate('capture')} aria-label="返回数据采集">
          <img src="/icons/job-assistant-mark.jpg" alt="" />
          <span>智聘工作站</span>
        </button>
        <nav className="primary-nav" aria-label="主导航">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${props.page === id ? 'is-active' : ''}`} onClick={() => props.onNavigate(id)}>
              <Icon size={18} weight={props.page === id ? 'fill' : 'regular'} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className={`nav-item ${props.page === 'profile' ? 'is-active' : ''}`} onClick={() => props.onNavigate('profile')}>
            <UserCircle size={18} weight={props.page === 'profile' ? 'fill' : 'regular'} /><span>个人画像</span>
          </button>
          <button className={`nav-item ${props.page === 'api' ? 'is-active' : ''}`} onClick={() => props.onNavigate('api')}>
            <Gear size={18} weight={props.page === 'api' ? 'fill' : 'regular'} /><span>API 设置</span>
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="topbar-page-label">{pageLabel(props.page)}</div>
          <label className="search-box"><MagnifyingGlass size={16} /><input placeholder="搜索职位、公司或技能" /></label>
          <div className="topbar-actions">
            <button className={`capture-switch ${props.captureEnabled ? 'is-on' : ''}`} onClick={props.onCaptureToggle} aria-pressed={props.captureEnabled}>
              <span className="status-dot" /> 采集 {props.captureEnabled ? '已开启' : '已关闭'}
            </button>
            <button className="icon-button" onClick={props.onRefresh} aria-label="刷新"><ArrowClockwise size={18} /></button>
            <button className="icon-button" onClick={props.onWindowToggle} aria-label={props.windowMode === 'half' ? '最大化' : '恢复半屏'}>
              {props.windowMode === 'half' ? <ArrowsOut size={18} /> : <ArrowsIn size={18} />}
            </button>
            <button className="avatar-button" aria-label="个人头像"><UserCircle size={22} weight="fill" /></button>
            <button className="icon-button" onClick={() => window.close()} aria-label="关闭"><X size={18} /></button>
          </div>
        </header>
        <main className="page-content">{props.children}</main>
      </div>
    </div>
  );
}

function pageLabel(page: WorkbenchPage): string {
  return ({ capture: '数据采集', analysis: '职位分析', resume: '简历工作台', profile: '个人画像', api: 'API 设置' })[page];
}
