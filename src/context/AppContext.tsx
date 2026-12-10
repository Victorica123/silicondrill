import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import rawDataset from '../data/questions.json';
import type {
  ActiveTab,
  AiConfig,
  ChatMessage,
  HighlightColor,
  Question,
  QuestionDataset,
  TextHighlight,
  UserAccount,
  UserSettings,
  UserWorkspaceData,
} from '../types';
import {
  applyRating,
  defaultWorkspace,
  ensureGuestAccount,
  getActiveUserId,
  loadAccounts,
  loadWorkspace,
  loginLocalAccount,
  registerLocalAccount,
  saveAccounts,
  saveWorkspace,
  setActiveUserId,
  todayStr,
  upsertDailyLog,
} from '../utils/storage';

const DATASET = rawDataset as unknown as QuestionDataset;

export interface DrillLaunchPreset {
  mode: 'high_freq' | 'due_review' | 'wrong_book' | 'mock_exam' | 'custom';
  groupId?: string;
  module?: string;
  kind?: 'all' | 'mcq' | 'qa';
  count?: number;
  shuffle?: boolean;
  uidList?: string[];
  label?: string;
}

export interface PendingAiAsk {
  questionUid: string;
  quotedText?: string;
  prompt: string;
  autoSend?: boolean;
  nonce: number;
}

interface AppContextValue {
  dataset: QuestionDataset;
  questionMap: Map<string, Question>;
  accounts: UserAccount[];
  currentUser: UserAccount | null;
  workspace: UserWorkspaceData;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedUid: string;
  setSelectedUid: (uid: string) => void;
  drillActiveUid: string | null;
  setDrillActiveUid: (uid: string | null) => void;
  studyFilterGroup: string;
  setStudyFilterGroup: (g: string) => void;
  studyFilterModule: string;
  setStudyFilterModule: (m: string) => void;
  studyFilterKind: 'all' | 'mcq' | 'qa';
  setStudyFilterKind: (k: 'all' | 'mcq' | 'qa') => void;
  aiDrawerOpen: boolean;
  setAiDrawerOpen: (v: boolean) => void;
  settingsModalOpen: boolean;
  setSettingsModalOpen: (v: boolean) => void;
  pendingAiAsk: PendingAiAsk | null;
  clearPendingAiAsk: () => void;
  askAi: (questionUid: string, prompt: string, quotedText?: string, autoSend?: boolean) => void;
  drillPreset: DrillLaunchPreset | null;
  launchDrill: (preset: DrillLaunchPreset) => void;
  clearDrillPreset: () => void;
  openInStudy: (uid: string, opts?: { module?: string; groupId?: string; kind?: 'all' | 'mcq' | 'qa' }) => void;

  // Auth actions
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (username: string, password: string, displayName?: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsGuest: () => void;
  switchAccount: (accountId: string) => void;
  logout: () => void;
  updateDisplayName: (name: string) => void;

  // Workspace mutations
  rateQuestion: (uid: string, rating: 'wrong' | 'fuzzy' | 'good') => void;
  markStudied: (uid: string) => void;
  toggleStar: (uid: string) => void;
  toggleWrongBook: (uid: string, inWrong: boolean) => void;
  addHighlight: (uid: string, section: 'title' | 'plain' | 'oral', text: string, color: HighlightColor, note?: string) => TextHighlight;
  updateHighlightNote: (uid: string, hlId: string, note: string) => void;
  removeHighlight: (uid: string, hlId: string) => void;
  savePersonalNote: (uid: string, note: string) => void;
  appendChatMessages: (uid: string, msgs: ChatMessage[]) => void;
  clearQuestionChat: (uid: string) => void;
  updateAiConfig: (cfg: AiConfig) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => { ok: boolean; error?: string };
  resetCurrentWorkspace: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const questionMap = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of DATASET.questions) map.set(q.uid, q);
    return map;
  }, []);

  const [accounts, setAccounts] = useState<UserAccount[]>(() => loadAccounts());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    const activeId = getActiveUserId();
    if (!activeId) return null;
    return loadAccounts().find((a) => a.id === activeId) || null;
  });

  const [workspace, setWorkspace] = useState<UserWorkspaceData>(() => {
    const activeId = getActiveUserId();
    return activeId ? loadWorkspace(activeId) : defaultWorkspace();
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedUid, setSelectedUidState] = useState<string>(() => {
    const activeId = getActiveUserId();
    const ws = activeId ? loadWorkspace(activeId) : null;
    if (ws?.lastQuestionUid && DATASET.questions.some((q) => q.uid === ws.lastQuestionUid)) {
      return ws.lastQuestionUid;
    }
    return DATASET.questions[0]?.uid || '';
  });
  const [studyFilterGroup, setStudyFilterGroup] = useState<string>('all');
  const [studyFilterModule, setStudyFilterModule] = useState<string>('all');
  const [studyFilterKind, setStudyFilterKind] = useState<'all' | 'mcq' | 'qa'>('all');
  const [drillActiveUid, setDrillActiveUid] = useState<string | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [pendingAiAsk, setPendingAiAsk] = useState<PendingAiAsk | null>(null);
  const [drillPreset, setDrillPreset] = useState<DrillLaunchPreset | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const isDark = workspace.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [workspace.settings.theme]);

  const mutateWorkspace = useCallback(
    (updater: (prev: UserWorkspaceData) => UserWorkspaceData) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (currentUser) {
          saveWorkspace(currentUser.id, next);
        }
        return next;
      });
    },
    [currentUser]
  );

  const setSelectedUid = useCallback(
    (uid: string) => {
      setSelectedUidState(uid);
      mutateWorkspace((prev) => ({ ...prev, lastQuestionUid: uid }));
    },
    [mutateWorkspace]
  );

  const loadUserSession = useCallback((acc: UserAccount) => {
    setAccounts(loadAccounts());
    setCurrentUser(acc);
    const ws = loadWorkspace(acc.id);
    setWorkspace(ws);
    if (ws.lastQuestionUid && questionMap.has(ws.lastQuestionUid)) {
      setSelectedUidState(ws.lastQuestionUid);
    } else {
      setSelectedUidState(DATASET.questions[0]?.uid || '');
    }
  }, [questionMap]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await loginLocalAccount(username, password);
      if (!res.ok) return { ok: false, error: res.error };
      loadUserSession(res.account);
      return { ok: true };
    },
    [loadUserSession]
  );

  const register = useCallback(
    async (username: string, password: string, displayName?: string) => {
      const res = await registerLocalAccount(username, password, displayName);
      if (!res.ok) return { ok: false, error: res.error };
      loadUserSession(res.account);
      return { ok: true };
    },
    [loadUserSession]
  );

  const loginAsGuest = useCallback(() => {
    const guest = ensureGuestAccount();
    loadUserSession(guest);
  }, [loadUserSession]);

  const switchAccount = useCallback(
    (accountId: string) => {
      const found = loadAccounts().find((a) => a.id === accountId);
      if (!found) return;
      setActiveUserId(found.id);
      loadUserSession(found);
    },
    [loadUserSession]
  );

  const logout = useCallback(() => {
    setActiveUserId(null);
    setCurrentUser(null);
  }, []);

  const updateDisplayName = useCallback(
    (name: string) => {
      if (!currentUser || !name.trim()) return;
      const updated = loadAccounts().map((a) =>
        a.id === currentUser.id ? { ...a, displayName: name.trim() } : a
      );
      saveAccounts(updated);
      setAccounts(updated);
      setCurrentUser({ ...currentUser, displayName: name.trim() });
    },
    [currentUser]
  );

  const rateQuestion = useCallback(
    (uid: string, rating: 'wrong' | 'fuzzy' | 'good') => {
      mutateWorkspace((prev) => ({
        ...prev,
        progress: {
          ...prev.progress,
          [uid]: applyRating(prev.progress[uid], rating),
        },
        dailyLogs: upsertDailyLog(prev.dailyLogs, uid, rating),
      }));
    },
    [mutateWorkspace]
  );

  const markStudied = useCallback(
    (uid: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        dailyLogs: upsertDailyLog(prev.dailyLogs, uid, 'view'),
      }));
    },
    [mutateWorkspace]
  );

  const toggleStar = useCallback(
    (uid: string) => {
      mutateWorkspace((prev) => {
        const cur = prev.progress[uid] || {
          status: 'new',
          wrongCount: 0,
          rightCount: 0,
          inWrongBook: false,
          starred: false,
          easeFactor: 2.5,
          intervalDays: 0,
          nextReviewDate: todayStr(0),
          lastReviewedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          progress: { ...prev.progress, [uid]: { ...cur, starred: !cur.starred } },
        };
      });
    },
    [mutateWorkspace]
  );

  const toggleWrongBook = useCallback(
    (uid: string, inWrong: boolean) => {
      mutateWorkspace((prev) => {
        const cur = prev.progress[uid] || {
          status: inWrong ? 'learning' : 'new',
          wrongCount: inWrong ? 1 : 0,
          rightCount: 0,
          inWrongBook: inWrong,
          starred: false,
          easeFactor: 2.5,
          intervalDays: inWrong ? 1 : 0,
          nextReviewDate: todayStr(inWrong ? 1 : 0),
          lastReviewedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [uid]: {
              ...cur,
              inWrongBook: inWrong,
              wrongCount: inWrong ? Math.max(1, cur.wrongCount + 1) : cur.wrongCount,
            },
          },
          dailyLogs: inWrong ? upsertDailyLog(prev.dailyLogs, uid, 'wrong') : prev.dailyLogs,
        };
      });
    },
    [mutateWorkspace]
  );

  const addHighlight = useCallback(
    (
      uid: string,
      section: 'title' | 'plain' | 'oral',
      text: string,
      color: HighlightColor,
      note?: string
    ): TextHighlight => {
      const hl: TextHighlight = {
        id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        section,
        text: text.trim(),
        color,
        note: note?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => {
        const existing = prev.annotations[uid] || {
          highlights: [],
          personalNote: '',
          updatedAt: new Date().toISOString(),
        };
        const deduped = existing.highlights.filter(
          (h) => !(h.section === section && h.text === hl.text)
        );
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [uid]: {
              ...existing,
              highlights: [...deduped, hl],
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
      return hl;
    },
    [mutateWorkspace]
  );

  const updateHighlightNote = useCallback(
    (uid: string, hlId: string, note: string) => {
      mutateWorkspace((prev) => {
        const existing = prev.annotations[uid];
        if (!existing) return prev;
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [uid]: {
              ...existing,
              highlights: existing.highlights.map((h) =>
                h.id === hlId ? { ...h, note: note.trim() || undefined } : h
              ),
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [mutateWorkspace]
  );

  const removeHighlight = useCallback(
    (uid: string, hlId: string) => {
      mutateWorkspace((prev) => {
        const existing = prev.annotations[uid];
        if (!existing) return prev;
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [uid]: {
              ...existing,
              highlights: existing.highlights.filter((h) => h.id !== hlId),
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [mutateWorkspace]
  );

  const savePersonalNote = useCallback(
    (uid: string, note: string) => {
      mutateWorkspace((prev) => {
        const existing = prev.annotations[uid] || {
          highlights: [],
          personalNote: '',
          updatedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [uid]: {
              ...existing,
              personalNote: note,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [mutateWorkspace]
  );

  const appendChatMessages = useCallback(
    (uid: string, msgs: ChatMessage[]) => {
      mutateWorkspace((prev) => {
        const old = prev.aiChats[uid] || [];
        return {
          ...prev,
          aiChats: {
            ...prev.aiChats,
            [uid]: [...old, ...msgs].slice(-24),
          },
        };
      });
    },
    [mutateWorkspace]
  );

  const clearQuestionChat = useCallback(
    (uid: string) => {
      mutateWorkspace((prev) => {
        const nextChats = { ...prev.aiChats };
        delete nextChats[uid];
        return { ...prev, aiChats: nextChats };
      });
    },
    [mutateWorkspace]
  );

  const updateAiConfig = useCallback(
    (cfg: AiConfig) => {
      mutateWorkspace((prev) => ({ ...prev, aiConfig: cfg }));
    },
    [mutateWorkspace]
  );

  const updateSettings = useCallback(
    (partial: Partial<UserSettings>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
    },
    [mutateWorkspace]
  );

  const exportBackupJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'SiliconDrill',
      account: currentUser
        ? { username: currentUser.username, displayName: currentUser.displayName }
        : null,
      // Exclude API Key by default? Actually keep non-key config and let user re-enter or keep cleanly
      workspace: {
        ...workspace,
        aiConfig: { ...workspace.aiConfig, apiKey: '' },
      },
    };
    return JSON.stringify(payload, null, 2);
  }, [currentUser, workspace]);

  const importBackupJson = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(raw);
        const incoming = parsed?.workspace || parsed;
        if (!incoming || typeof incoming !== 'object' || !('progress' in incoming)) {
          return { ok: false, error: '备份文件格式不正确，缺少 progress 字段' };
        }
        mutateWorkspace((prev) => ({
          ...defaultWorkspace(),
          ...incoming,
          // Preserve current API key if backup omitted it
          aiConfig: {
            ...prev.aiConfig,
            ...(incoming.aiConfig || {}),
            apiKey: incoming.aiConfig?.apiKey || prev.aiConfig.apiKey,
          },
        }));
        return { ok: true };
      } catch (e) {
        return { ok: false, error: `JSON 解析失败：${e instanceof Error ? e.message : String(e)}` };
      }
    },
    [mutateWorkspace]
  );

  const resetCurrentWorkspace = useCallback(() => {
    mutateWorkspace((prev) => ({
      ...defaultWorkspace(),
      aiConfig: prev.aiConfig,
      settings: prev.settings,
    }));
  }, [mutateWorkspace]);

  const askAi = useCallback(
    (questionUid: string, prompt: string, quotedText?: string, autoSend = true) => {
      setAiDrawerOpen(true);
      setPendingAiAsk({
        questionUid,
        prompt,
        quotedText,
        autoSend,
        nonce: Date.now(),
      });
    },
    []
  );

  const clearPendingAiAsk = useCallback(() => setPendingAiAsk(null), []);

  const launchDrill = useCallback((preset: DrillLaunchPreset) => {
    setDrillPreset(preset);
    setActiveTab('drill');
  }, []);

  const clearDrillPreset = useCallback(() => setDrillPreset(null), []);

  const openInStudy = useCallback(
    (uid: string, opts?: { module?: string; groupId?: string; kind?: 'all' | 'mcq' | 'qa' }) => {
      if (opts?.groupId !== undefined) setStudyFilterGroup(opts.groupId);
      if (opts?.module !== undefined) setStudyFilterModule(opts.module);
      if (opts?.kind !== undefined) setStudyFilterKind(opts.kind);
      setSelectedUid(uid);
      setActiveTab('study');
    },
    [setSelectedUid]
  );

  return (
    <AppContext.Provider
      value={{
        dataset: DATASET,
        questionMap,
        accounts,
        currentUser,
        workspace,
        activeTab,
        setActiveTab,
        selectedUid,
        setSelectedUid,
        drillActiveUid,
        setDrillActiveUid,
        studyFilterGroup,
        setStudyFilterGroup,
        studyFilterModule,
        setStudyFilterModule,
        studyFilterKind,
        setStudyFilterKind,
        aiDrawerOpen,
        setAiDrawerOpen,
        settingsModalOpen,
        setSettingsModalOpen,
        pendingAiAsk,
        clearPendingAiAsk,
        askAi,
        drillPreset,
        launchDrill,
        clearDrillPreset,
        openInStudy,
        login,
        register,
        loginAsGuest,
        switchAccount,
        logout,
        updateDisplayName,
        rateQuestion,
        markStudied,
        toggleStar,
        toggleWrongBook,
        addHighlight,
        updateHighlightNote,
        removeHighlight,
        savePersonalNote,
        appendChatMessages,
        clearQuestionChat,
        updateAiConfig,
        updateSettings,
        exportBackupJson,
        importBackupJson,
        resetCurrentWorkspace,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
