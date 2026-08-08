import {
  ArrowClockwise,
  ArrowsIn,
  ArrowsOut,
  ChartBar,
  Database,
  FileText,
  Gear,
  MagnifyingGlass,
  Question,
  UserCircle,
  X
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { WorkbenchPage } from '../types';

interface AppShellProps {
  page: WorkbenchPage;
  windowMode: 'half' | 'maximized';
  onNavigate: (page: WorkbenchPage) => void;
  onWindowToggle: () => void;
  onRefresh: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  children: ReactNode;
}

export function AppShell(props: AppShellProps) {
  const nav = [
    { id: 'capture' as const, label: '数据采集', icon: Database },
    { id: 'analysis' as const, label: '职位分析', icon: ChartBar },
    { id: 'resume' as const, label: '简历工作台', icon: FileText },
    { id: 'profile' as const, label: '个人画像', icon: UserCircle },
    { id: 'api' as const, label: 'API 设置', icon: Gear }
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => props.onNavigate('capture')} aria-label="返回数据采集">
          <img src="/icons/icon-128.png" alt="" />
          <span>智聘工作站</span>
        </button>
        <nav className="primary-nav" aria-label="主导航">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} aria-label={label} className={`nav-item ${props.page === id ? 'is-active' : ''}`} onClick={() => props.onNavigate(id)}>
              <Icon size={18} weight={props.page === id ? 'fill' : 'regular'} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom" aria-label="使用说明与更新">
          <button aria-label="使用说明与更新" className={`nav-item ${props.page === 'support' || props.page === 'help' || props.page === 'updates' ? 'is-active' : ''}`} onClick={() => props.onNavigate('support')}>
            <Question size={18} weight={props.page === 'support' || props.page === 'help' || props.page === 'updates' ? 'fill' : 'regular'} /><span>使用说明与更新</span>
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <label className="search-box">
            <MagnifyingGlass size={16} />
            <input
              type="search"
              value={props.searchQuery ?? ''}
              onChange={(event) => props.onSearchQueryChange?.(event.target.value)}
              placeholder="搜索职位、公司或技能"
              aria-label="搜索职位、公司或技能"
            />
          </label>
          <div className="topbar-actions">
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
