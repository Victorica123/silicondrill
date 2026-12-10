import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useApp, type SettingsTab } from '../context/AppContext';
import { AI_PRESETS, testAiConnection } from '../utils/aiClient';

const AVATAR_SWATCHES = [
  '#2557d6',
  '#0f766e',
  '#7c3aed',
  '#c2410c',
  '#be123c',
  '#1d4ed8',
  '#047857',
  '#0369a1',
];

const ROLE_PRESETS = [
  '数字 IC 后端',
  '数字前端 / RTL',
  'STA 与综合',
  '验证与 DFT',
  '全流程备考',
];

export const SettingsModal: React.FC = () => {
  const {
    settingsModalOpen,
    settingsInitialTab,
    setSettingsModalOpen,
    currentUser,
    syncStatus,
    lastSyncedAt,
    syncNow,
    workspace,
    updateAiConfig,
    updateSettings,
    updateProfile,
    changePassword,
    exportBackupJson,
    importBackupJson,
    resetCurrentWorkspace,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>(settingsInitialTab);
  const [cfg, setCfg] = useState(workspace.aiConfig);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savedToast, setSavedToast] = useState('');

  // Profile drafts
  const [nameDraft, setNameDraft] = useState(currentUser?.displayName || '');
  const [roleDraft, setRoleDraft] = useState(currentUser?.targetRole || '');
  const [bioDraft, setBioDraft] = useState(currentUser?.bio || '');
  const [colorDraft, setColorDraft] = useState(currentUser?.avatarColor || '#2557d6');
  const [goalDraft, setGoalDraft] = useState(workspace.settings.dailyGoal || 20);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  // Password change drafts
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  const [importMsg, setImportMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Sync drafts only when modal opens (not when saving updates currentUser, so toast stays visible)
  useEffect(() => {
    if (!settingsModalOpen) return;
    setTab(settingsInitialTab);
    setCfg(workspace.aiConfig);
    setNameDraft(currentUser?.displayName || '');
    setRoleDraft(currentUser?.targetRole || '');
    setBioDraft(currentUser?.bio || '');
    setColorDraft(currentUser?.avatarColor || '#2557d6');
    setGoalDraft(workspace.settings.dailyGoal || 20);
    setProfileMsg(null);
    setImportMsg(null);
    setPwdMsg(null);
    setTestResult(null);
    setSavedToast('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsModalOpen, settingsInitialTab]);

  if (!settingsModalOpen) return null;

  const selectPreset = (presetId: string) => {
    const p = AI_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setCfg((prev) => ({
      ...prev,
      providerPreset: p.id,
      baseUrl: p.baseUrl || prev.baseUrl,
      model: p.defaultModel || prev.model,
    }));
    setTestResult(null);
  };

  const handleSaveAi = () => {
    updateAiConfig(cfg);
    setSavedToast('AI 模型配置已保存（Key 仅存本地浏览器）');
    setTimeout(() => setSavedToast(''), 2500);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    updateAiConfig(cfg);
    const res = await testAiConnection(cfg);
    setTesting(false);
    if (res.ok) {
      setTestResult({ ok: true, msg: `连通成功！模型回复：${res.reply}` });
    } else {
      setTestResult({ ok: false, msg: res.error });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (!nameDraft.trim()) {
      setProfileMsg({ ok: false, msg: '显示昵称不能为空' });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateProfile({
        displayName: nameDraft.trim(),
        targetRole: roleDraft.trim(),
        bio: bioDraft.trim(),
        avatarColor: colorDraft,
      });
      updateSettings({ dailyGoal: goalDraft });
      if (res.ok) {
        setProfileMsg({
          ok: true,
          msg: currentUser?.isCloud ? '个人资料已保存至云端数据库' : '本地资料已更新',
        });
      } else {
        setProfileMsg({ ok: false, msg: res.error || '保存失败' });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPwd.length < 6) {
      setPwdMsg({ ok: false, msg: '新密码至少 6 位' });
      return;
    }
    setPwdBusy(true);
    try {
      const res = await changePassword(oldPwd, newPwd);
      if (res.ok) {
        setOldPwd('');
        setNewPwd('');
        setPwdMsg({ ok: true, msg: '密码已更新，其他设备登录态已自动失效' });
      } else {
        setPwdMsg({ ok: false, msg: res.error || '修改失败' });
      }
    } finally {
      setPwdBusy(false);
    }
  };

  const handleDownloadBackup = () => {
    const raw = exportBackupJson();
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silicondrill-backup-${currentUser?.username || 'user'}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJson(String(reader.result || ''));
      setImportMsg(
        res.ok
          ? {
              ok: true,
              msg: currentUser?.isCloud
                ? '备份导入成功，已自动同步到云端！'
                : '备份导入成功！进度与标注已恢复。',
            }
          : { ok: false, msg: res.error || '导入失败' }
      );
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const activePreset = AI_PRESETS.find((x) => x.id === cfg.providerPreset);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="个人资料与系统设置"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            个人资料与系统设置
          </h2>
          <button
            type="button"
            aria-label="关闭设置窗口"
            onClick={() => setSettingsModalOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-100 px-6 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-semibold transition ${
              tab === 'profile'
                ? 'border-[#1d3557] text-[#1d3557] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <User className="h-4 w-4" /> 个人资料与账号
          </button>
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-semibold transition ${
              tab === 'ai'
                ? 'border-[#1d3557] text-[#1d3557] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <KeyRound className="h-4 w-4" /> AI 模型 API
          </button>
          <button
            type="button"
            onClick={() => setTab('data')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-semibold transition ${
              tab === 'data'
                ? 'border-[#1d3557] text-[#1d3557] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Database className="h-4 w-4" /> 备份与重置
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'profile' && (
            <div className="space-y-5">
              {/* Cloud Status Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white shadow-xs"
                    style={{ backgroundColor: colorDraft }}
                  >
                    {(nameDraft || currentUser?.username || 'U').slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span>@{currentUser?.username}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                          currentUser?.isCloud
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {currentUser?.isCloud ? '云端持久化账号' : '本地游客'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {currentUser?.isCloud
                        ? lastSyncedAt
                          ? `最近同步：${new Date(lastSyncedAt).toLocaleString()}`
                          : '进度、错题与个人资料实时同步到服务器'
                        : '仅存于当前浏览器，建议退出后注册云端账号跨设备同步'}
                    </div>
                  </div>
                </div>

                {currentUser?.isCloud && (
                  <button
                    type="button"
                    onClick={() => void syncNow()}
                    disabled={syncStatus === 'syncing'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {syncStatus === 'syncing' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    立即同步
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      显示昵称
                    </label>
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={32}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      每日刷题目标（题/天）
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={goalDraft}
                      onChange={(e) => setGoalDraft(Math.max(5, Number(e.target.value) || 20))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    目标岗位 / 备考方向
                  </label>
                  <input
                    type="text"
                    value={roleDraft}
                    onChange={(e) => setRoleDraft(e.target.value)}
                    placeholder="如：数字 IC 后端、STA 工程师、26 届校招…"
                    maxLength={40}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ROLE_PRESETS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRoleDraft(r)}
                        className={`rounded-md px-2 py-0.5 text-[11px] transition ${
                          roleDraft === r
                            ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-slate-100 text-slate-500 hover:text-slate-800 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    个人简介 / 备考计划
                  </label>
                  <textarea
                    rows={2}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    maxLength={200}
                    placeholder="记录你的目标公司、面试时间或薄弱模块…"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    头像主题色
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`选择颜色 ${c}`}
                        onClick={() => setColorDraft(c)}
                        className={`h-6 w-6 rounded-full transition ${
                          colorDraft === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                {profileMsg && (
                  <div
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium ${
                      profileMsg.ok
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}
                  >
                    {profileMsg.ok && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {profileMsg.msg}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  {currentUser?.isCloud ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPwdForm(!showPwdForm);
                        setPwdMsg(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      {showPwdForm ? '收起修改密码' : '修改登录密码'}
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d3557] px-5 py-2 text-xs font-semibold text-white hover:bg-[#162844] disabled:opacity-60"
                  >
                    {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    保存个人资料
                  </button>
                </div>
              </form>

              {currentUser?.isCloud && showPwdForm && (
                <form
                  onSubmit={handleChangePassword}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    修改登录密码
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="password"
                      value={oldPwd}
                      onChange={(e) => setOldPwd(e.target.value)}
                      placeholder="输入当前密码"
                      required
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="password"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      placeholder="输入新密码（至少 6 位）"
                      required
                      minLength={6}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  {pwdMsg && (
                    <div
                      className={`text-xs ${
                        pwdMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {pwdMsg.msg}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={pwdBusy}
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600"
                  >
                    {pwdBusy ? '提交中…' : '确认修改密码'}
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'ai' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50/80 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>API Key 仅存在本地浏览器、绝不上传服务器；模型预设与地址可随账号同步。</span>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  一键选择常用厂商预设
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {AI_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectPreset(p.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition ${
                        cfg.providerPreset === p.id
                          ? 'border-[#1d3557] bg-blue-50 text-[#1d3557] dark:border-sky-400 dark:bg-blue-950/60 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                {activePreset && (
                  <p className="mt-1.5 text-[11px] text-slate-400">{activePreset.note}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  API Base URL（OpenAI 兼容地址）
                </label>
                <input
                  type="text"
                  value={cfg.baseUrl}
                  onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    API Key（仅存本机）
                  </label>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={cfg.apiKey}
                      onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                      placeholder={activePreset?.placeholderKey || 'sk-...'}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="button"
                      aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                      onClick={() => setShowKey(!showKey)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    模型名称（Model）
                  </label>
                  <input
                    type="text"
                    value={cfg.model}
                    onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                    placeholder="deepseek-chat / gpt-4o-mini / qwen-plus"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {testResult && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs ${
                    testResult.ok
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {testResult.msg}
                </div>
              )}

              {savedToast && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> {savedToast}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleTest()}
                  disabled={testing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  测试连通性
                </button>
                <button
                  type="button"
                  onClick={handleSaveAi}
                  className="rounded-xl bg-[#1d3557] px-5 py-2 text-xs font-semibold text-white hover:bg-[#162844]"
                >
                  保存配置
                </button>
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div className="space-y-4">
              {currentUser?.isCloud && (
                <div className="flex items-center gap-2 rounded-xl bg-blue-50/80 px-3 py-2 text-xs text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">
                  <Cloud className="h-4 w-4 shrink-0" />
                  <span>当前为云端账号，所有进度、错题与笔记已自动持久化到服务器；JSON 备份可作为额外本地存档或导入旧数据。</span>
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  数据导入 / 导出（JSON）
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  导出文件不含 API Key；导入后会自动同步到当前账号（含云端）。
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" /> 导出学习备份 (.json)
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Upload className="h-3.5 w-3.5" /> 导入备份恢复进度
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          '确认清空当前账号的全部学习记录、错题本与标注吗？（不影响个人资料和 AI Key）'
                        )
                      ) {
                        resetCurrentWorkspace();
                        setImportMsg({ ok: true, msg: '已重置当前账号的学习数据。' });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> 重置学习进度
                  </button>
                </div>

                {importMsg && (
                  <div
                    className={`mt-3 rounded-xl px-3 py-2 text-xs ${
                      importMsg.ok
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}
                  >
                    {importMsg.msg}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
