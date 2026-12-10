import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AI_PRESETS, testAiConnection } from '../utils/aiClient';

export const SettingsModal: React.FC = () => {
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    currentUser,
    workspace,
    updateAiConfig,
    updateSettings,
    updateDisplayName,
    exportBackupJson,
    importBackupJson,
    resetCurrentWorkspace,
  } = useApp();

  const [tab, setTab] = useState<'ai' | 'data'>('ai');
  const [cfg, setCfg] = useState(workspace.aiConfig);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savedToast, setSavedToast] = useState('');
  const [nameDraft, setNameDraft] = useState(currentUser?.displayName || '');
  const [goalDraft, setGoalDraft] = useState(workspace.settings.dailyGoal || 20);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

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
    setSavedToast('AI 模型配置已保存至本机浏览器');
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
          ? { ok: true, msg: '备份导入成功！你的刷题进度、错题本和标注已恢复。' }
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
      aria-label="模型 API 配置与本地数据管理"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              模型 API 配置 & 本地数据管理
            </h2>
          </div>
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
            onClick={() => setTab('ai')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-semibold transition ${
              tab === 'ai'
                ? 'border-[#1d3557] text-[#1d3557] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <KeyRound className="h-4 w-4" /> AI 助手模型 API（BYOK）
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
            <User className="h-4 w-4" /> 个人目标 & 本地备份
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'ai' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50/80 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>API Key 仅存在本地浏览器，请求直连模型厂商。</span>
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
                    API Key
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
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    显示昵称
                  </label>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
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
                <button
                  type="button"
                  onClick={() => {
                    updateDisplayName(nameDraft);
                    updateSettings({ dailyGoal: goalDraft });
                    setImportMsg({ ok: true, msg: '个人偏好已更新' });
                  }}
                  className="rounded-xl bg-[#1d3557] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162844]"
                >
                  保存个人偏好
                </button>
              </div>

              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  本地数据备份（JSON）
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  导出文件不含 API Key，可随时跨设备导入恢复。
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" /> 导出我的学习备份 (.json)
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
                      if (window.confirm('确认清空当前账号的全部学习记录、错题本与标注吗？（不影响 AI Key）')) {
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
