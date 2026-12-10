import React, { useState } from 'react';
import { ArrowRight, Cloud, Cpu, Loader2, Lock, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

const ROLE_OPTIONS = [
  '数字 IC 后端',
  '数字前端 / RTL',
  'STA 与综合',
  '验证与 DFT',
  '全流程备考',
];

export const AuthGate: React.FC = () => {
  const { login, register, loginAsGuest, dataset } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [targetRole, setTargetRole] = useState('数字 IC 后端');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim();
    if (!cleanUser) {
      setError('请输入用户名');
      return;
    }
    if (password.length < 6) {
      setError('密码至少需要 6 位');
      return;
    }
    setBusy(true);
    try {
      const res =
        mode === 'register'
          ? await register(cleanUser, password, displayName.trim() || cleanUser, targetRole)
          : await login(cleanUser, password);
      if (!res.ok) setError(res.error || '操作失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4 py-12 dark:bg-[#09090b]">
      <div className="w-full max-w-[400px]">
        {/* Brand Header */}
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

        {/* Cloud Auth Card */}
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="mb-5 flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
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
              账号登录
            </button>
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
              注册新账号
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="用户名（2-32 位中英文/数字）"
                required
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 py-2.5 pl-9 pr-3 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-white"
              />
            </div>

            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="密码（至少 6 位）"
                required
                minLength={6}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 py-2.5 pl-9 pr-3 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-white"
              />
            </div>

            {mode === 'register' && (
              <>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="显示昵称（选填）"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-white"
                />

                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-zinc-400">目标方向</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_OPTIONS.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setTargetRole(role)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                          targetRole === role
                            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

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
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {mode === 'register' ? '注册并进入' : '登录'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <button
            type="button"
            onClick={loginAsGuest}
            className="mt-3 w-full rounded-xl border border-zinc-200 bg-white py-2.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            游客体验（仅存当前浏览器）
          </button>
        </div>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-400">
          <Cloud className="h-3.5 w-3.5 text-blue-500" />
          <span>云端账号跨设备持久化同步 · AI Key 仅存本机</span>
        </div>
      </div>
    </div>
  );
};
