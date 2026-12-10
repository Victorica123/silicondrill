import React, { useState } from 'react';
import { ArrowRight, Cpu, Lock, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AuthGate: React.FC = () => {
  const { accounts, login, register, loginAsGuest, switchAccount, dataset } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>(accounts.length > 0 ? 'login' : 'register');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res =
        mode === 'register'
          ? await register(username, password, displayName || username)
          : await login(username, password);
      if (!res.ok) setError(res.error || '操作失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4 py-12 dark:bg-[#09090b]">
      <div className="w-full max-w-[400px]">
        {/* Minimalist Brand Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-900 text-blue-400 shadow-sm dark:bg-zinc-100 dark:text-blue-600">
            <Cpu className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            芯刷 SiliconDrill
          </h1>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            数字 IC 全流程笔面试题库 · {dataset.total} 题 · {dataset.modules.length} 大板块
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:border-zinc-800 dark:bg-zinc-900/90">
          {accounts.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 text-[11px] font-medium text-zinc-400">快速进入</div>
              <div className="flex flex-wrap gap-1.5">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => switchAccount(acc.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-blue-400 hover:text-blue-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                      style={{ backgroundColor: acc.avatarColor }}
                    >
                      {acc.displayName.slice(0, 1).toUpperCase()}
                    </span>
                    {acc.displayName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mb-5 flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              创建账号
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              登录
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="用户名"
                required
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 py-2.5 pl-9 pr-3 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-white"
              />
            </div>

            {mode === 'register' && (
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="昵称（选填）"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-white"
              />
            )}

            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="口令（选填）"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 py-2.5 pl-9 pr-3 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-white"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {mode === 'register' ? '进入学习空间' : '登录'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={loginAsGuest}
            className="mt-3 w-full rounded-xl border border-zinc-200 bg-white py-2.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            游客体验
          </button>
        </div>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>纯本地缓存 · 服务器不保存账号、进度或 API Key</span>
        </div>
      </div>
    </div>
  );
};
