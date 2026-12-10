import React, { useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Cloud,
  CloudOff,
  Cpu,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  Settings,
  Sun,
  UserCircle2,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ActiveTab } from '../types';

export const Navbar: React.FC = () => {
  const {
    currentUser,
    syncStatus,
    syncNow,
    workspace,
    activeTab,
    setActiveTab,
    openSettings,
    updateSettings,
    logout,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  const wrongCount = Object.values(workspace.progress).filter((p) => p.inWrongBook).length;

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: '总览', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { id: 'study', label: '学习', icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: 'drill', label: '刷题', icon: <Zap className="h-3.5 w-3.5" /> },
    {
      id: 'notebook',
      label: '错题与导出',
      icon: <BookMarked className="h-3.5 w-3.5" />,
      badge: wrongCount > 0 ? wrongCount : undefined,
    },
  ];

  return (
    <header className="no-print sticky top-0 z-30 h-14 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090b]/85">
      <div className="mx-auto flex h-full max-w-[1520px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-blue-400 dark:bg-zinc-100 dark:text-blue-600">
            <Cpu className="h-4 w-4" />
          </div>
          <span className="hidden text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:inline">
            SiliconDrill
          </span>
        </button>

        {/* Minimalist Segmented Navigation */}
        <nav className="flex items-center gap-0.5 rounded-xl bg-zinc-100/90 p-1 dark:bg-zinc-900">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition sm:px-3.5 ${
                  active
                    ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          {currentUser?.isCloud && (
            <button
              type="button"
              onClick={() => void syncNow()}
              title={
                syncStatus === 'error'
                  ? '同步失败，点击重试'
                  : syncStatus === 'syncing'
                  ? '正在同步至云端…'
                  : '云端已同步（点击立即同步）'
              }
              className={`hidden items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition md:inline-flex ${
                syncStatus === 'error'
                  ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-blue-500" /> 同步中
                </>
              ) : syncStatus === 'error' ? (
                <>
                  <CloudOff className="h-3 w-3 text-amber-500" /> 重试同步
                </>
              ) : (
                <>
                  <Cloud className="h-3 w-3 text-emerald-500" /> 已同步
                </>
              )}
            </button>
          )}

          <button
            type="button"
            aria-label="设置"
            onClick={() => openSettings('ai')}
            className="rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label="切换主题"
            onClick={() =>
              updateSettings({ theme: workspace.settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            {workspace.settings.theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {currentUser && (
            <div className="relative ml-1">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-2 rounded-full border border-zinc-200/90 bg-white py-1 pl-1 pr-2.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <span
                  className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                  style={{ backgroundColor: currentUser.avatarColor }}
                >
                  {currentUser.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[80px] truncate sm:inline">
                  {currentUser.displayName}
                </span>
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                    <div className="border-b border-zinc-100 px-2.5 py-2 dark:border-zinc-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                          {currentUser.displayName}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            currentUser.isCloud
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                          }`}
                        >
                          {currentUser.isCloud ? '云端账号' : '本地游客'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        @{currentUser.username}
                        {currentUser.targetRole ? ` · ${currentUser.targetRole}` : ''}
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          openSettings('profile');
                          setMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <UserCircle2 className="h-3.5 w-3.5" /> 个人资料与账号
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          openSettings('ai');
                          setMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Settings className="h-3.5 w-3.5" /> AI 模型与数据备份
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void logout();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="h-3.5 w-3.5" /> 退出登录
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
