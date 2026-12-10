import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import rawDataset from '../data/questions.json';
import type {
  ActiveTab,
  AiConfig,
  ChatMessage,
  HighlightColor,
  Question,
  QuestionDataset,
  SyncStatus,
  TextHighlight,
  UserAccount,
  UserSettings,
  UserWorkspaceData,
} from '../types';
import {
  cloudChangePassword,
  cloudFetchMe,
  cloudLogin,
  cloudLogout,
  cloudRegister,
  cloudSaveWorkspace,
  cloudUpdateProfile,
  getCachedCloudUser,
  getCloudToken,
  setCachedCloudUser,
  setCloudToken,
} from '../utils/cloudApi';
import {
  applyRating,
  defaultWorkspace,
  ensureGuestAccount,
  getActiveUserId,
  loadAccounts,
  loadLocalAiKey,
  loadWorkspace,
  normalizeWorkspace,
  saveAccounts,
  saveLocalAiKey,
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

export type SettingsTab = 'profile' | 'ai' | 'data';

export interface ProfilePatch {
  displayName?: string;
  targetRole?: string;
  bio?: string;
  avatarColor?: string;
}

interface AppContextValue {
  dataset: QuestionDataset;
  questionMap: Map<string, Question>;
  accounts: UserAccount[];
  currentUser: UserAccount | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncNow: () => Promise<boolean>;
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
  settingsInitialTab: SettingsTab;
  setSettingsModalOpen: (v: boolean) => void;
  openSettings: (tab?: SettingsTab) => void;
  pendingAiAsk: PendingAiAsk | null;
  clearPendingAiAsk: () => void;
  askAi: (questionUid: string, prompt: string, quotedText?: string, autoSend?: boolean) => void;
  drillPreset: DrillLaunchPreset | null;
  launchDrill: (preset: DrillLaunchPreset) => void;
  clearDrillPreset: () => void;
  openInStudy: (uid: string, opts?: { module?: string; groupId?: string; kind?: 'all' | 'mcq' | 'qa' }) => void;

  // Auth & Profile actions
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (
    username: string,
    password: string,
    displayName?: string,
    targetRole?: string,
    bio?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginAsGuest: () => void;
  switchAccount: (accountId: string) => void;
  logout: () => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateDisplayName: (name: string) => void;

  // Workspace mutations
  rateQuestion: (uid: string, rating: 'wrong' | 'fuzzy' | 'good') => void;
  markStudied: (uid: string) => void;
  toggleStar: (uid: string) => void;
  toggleWrongBook: (uid: string, inWrong: boolean) => void;
  addHighlight: (
    uid: string,
    section: 'title' | 'plain' | 'oral',
    text: string,
    color: HighlightColor,
    note?: string
  ) => TextHighlight;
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
    if (getCloudToken()) return getCachedCloudUser();
    const activeId = getActiveUserId();
    if (!activeId) return null;
    const found = loadAccounts().find((a) => a.id === activeId);
    return found?.isGuest ? found : null;
  });
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getCloudToken()));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    getCloudToken() ? 'idle' : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<UserWorkspaceData>(() => {
    const cachedUser = getCloudToken() ? getCachedCloudUser() : null;
    if (cachedUser) {
      return normalizeWorkspace(loadWorkspace(cachedUser.id), loadLocalAiKey(cachedUser.id));
    }
    const activeId = getActiveUserId();
    return activeId ? normalizeWorkspace(loadWorkspace(activeId), loadLocalAiKey(activeId)) : defaultWorkspace();
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedUid, setSelectedUidState] = useState<string>(() => {
    if (workspace.lastQuestionUid && DATASET.questions.some((q) => q.uid === workspace.lastQuestionUid)) {
      return workspace.lastQuestionUid;
    }
    return DATASET.questions[0]?.uid || '';
  });
  const [studyFilterGroup, setStudyFilterGroup] = useState<string>('all');
  const [studyFilterModule, setStudyFilterModule] = useState<string>('all');
  const [studyFilterKind, setStudyFilterKind] = useState<'all' | 'mcq' | 'qa'>('all');
  const [drillActiveUid, setDrillActiveUid] = useState<string | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('profile');
  const [pendingAiAsk, setPendingAiAsk] = useState<PendingAiAsk | null>(null);
  const [drillPreset, setDrillPreset] = useState<DrillLaunchPreset | null>(null);

  // Refs for race-free debounced sync & tab-close flush
  const tokenRef = useRef<string | null>(getCloudToken());
  const userRef = useRef<UserAccount | null>(currentUser);
  const workspaceRef = useRef<UserWorkspaceData>(workspace);
  const dirtyRef = useRef<boolean>(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    userRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const isDark = workspace.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [workspace.settings.theme]);

  const applyCloudSession = useCallback(
    (
      token: string,
      user: UserAccount,
      incomingWs: UserWorkspaceData,
      updatedAt?: string
    ) => {
      const cloudUser: UserAccount = { ...user, isCloud: true, isGuest: false };
      tokenRef.current = token;
      setCloudToken(token);
      setCachedCloudUser(cloudUser);
      setActiveUserId(cloudUser.id);
      const localKey = loadLocalAiKey(cloudUser.id);
      const merged = normalizeWorkspace(incomingWs, localKey);
      saveWorkspace(cloudUser.id, merged);
      dirtyRef.current = false;
      userRef.current = cloudUser;
      workspaceRef.current = merged;
      setCurrentUser(cloudUser);
      setWorkspace(merged);
      setSyncStatus('synced');
      if (updatedAt) setLastSyncedAt(updatedAt);
      if (merged.lastQuestionUid && questionMap.has(merged.lastQuestionUid)) {
        setSelectedUidState(merged.lastQuestionUid);
      } else {
        setSelectedUidState(DATASET.questions[0]?.uid || '');
      }
    },
    [questionMap]
  );

  // Restore cloud session on mount
  useEffect(() => {
    const tok = getCloudToken();
    if (!tok) {
      setAuthLoading(false);
      return;
    }
    let cancelled = false;
    setAuthLoading(true);
    void cloudFetchMe(tok).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        applyCloudSession(tok, res.user, res.workspace, res.updatedAt);
      } else if (res.status === 401) {
        tokenRef.current = null;
        setCloudToken(null);
        setCachedCloudUser(null);
        setActiveUserId(null);
        setCurrentUser(null);
        setSyncStatus('idle');
      } else {
        // Offline / transient network error: keep cached user if present
        const cached = getCachedCloudUser();
        if (cached) {
          setCurrentUser(cached);
          setSyncStatus('error');
        }
      }
      setAuthLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [applyCloudSession]);

  const flushCloudSync = useCallback(async (keepalive = false): Promise<boolean> => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const tok = tokenRef.current;
    const usr = userRef.current;
    if (!tok || !usr?.isCloud) return false;
    setSyncStatus('syncing');
    dirtyRef.current = false;
    const res = await cloudSaveWorkspace(tok, workspaceRef.current, keepalive);
    if (res.ok) {
      setSyncStatus('synced');
      setLastSyncedAt(res.updatedAt);
      return true;
    }
    dirtyRef.current = true;
    if (res.status === 401) {
      tokenRef.current = null;
      setCloudToken(null);
      setCachedCloudUser(null);
      setCurrentUser(null);
      setSyncStatus('idle');
      return false;
    }
    setSyncStatus('error');
    return false;
  }, []);

  const scheduleCloudSync = useCallback(() => {
    if (!tokenRef.current || !userRef.current?.isCloud) return;
    dirtyRef.current = true;
    setSyncStatus('syncing');
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void flushCloudSync(false);
    }, 800);
  }, [flushCloudSync]);

  // Flush unsaved changes when user closes/hides tab
  useEffect(() => {
    const handleFlush = () => {
      if (dirtyRef.current && tokenRef.current && userRef.current?.isCloud) {
        void flushCloudSync(true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') handleFlush();
    };
    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushCloudSync]);

  const syncNow = useCallback(async (): Promise<boolean> => {
    return flushCloudSync(false);
  }, [flushCloudSync]);

  const mutateWorkspace = useCallback(
    (updater: (prev: UserWorkspaceData) => UserWorkspaceData) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        workspaceRef.current = next;
        const usr = userRef.current;
        if (usr) {
          saveWorkspace(usr.id, next);
          if (usr.isCloud && tokenRef.current) {
            scheduleCloudSync();
          }
        }
        return next;
      });
    },
    [scheduleCloudSync]
  );

  const setSelectedUid = useCallback(
    (uid: string) => {
      setSelectedUidState(uid);
      mutateWorkspace((prev) => ({ ...prev, lastQuestionUid: uid }));
    },
    [mutateWorkspace]
  );

  const loadLocalGuestSession = useCallback(
    (acc: UserAccount) => {
      tokenRef.current = null;
      setCloudToken(null);
      setCachedCloudUser(null);
      setAccounts(loadAccounts());
      const ws = normalizeWorkspace(loadWorkspace(acc.id), loadLocalAiKey(acc.id));
      userRef.current = acc;
      workspaceRef.current = ws;
      dirtyRef.current = false;
      setCurrentUser(acc);
      setWorkspace(ws);
      setSyncStatus('local');
      setLastSyncedAt(null);
      if (ws.lastQuestionUid && questionMap.has(ws.lastQuestionUid)) {
        setSelectedUidState(ws.lastQuestionUid);
      } else {
        setSelectedUidState(DATASET.questions[0]?.uid || '');
      }
    },
    [questionMap]
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await cloudLogin({ username, password });
      if (!res.ok) return { ok: false, error: res.error };
      if (!res.token) return { ok: false, error: '登录凭证异常，请重试' };
      applyCloudSession(res.token, res.user, res.workspace, res.updatedAt);
      return { ok: true };
    },
    [applyCloudSession]
  );

  const register = useCallback(
    async (
      username: string,
      password: string,
      displayName?: string,
      targetRole?: string,
      bio?: string
    ) => {
      const res = await cloudRegister({
        username,
        password,
        displayName,
        targetRole,
        bio,
      });
      if (!res.ok) return { ok: false, error: res.error };
      if (!res.token) return { ok: false, error: '注册凭证异常，请重试' };
      applyCloudSession(res.token, res.user, res.workspace, res.updatedAt);
      return { ok: true };
    },
    [applyCloudSession]
  );

  const loginAsGuest = useCallback(() => {
    const guest = ensureGuestAccount();
    loadLocalGuestSession(guest);
  }, [loadLocalGuestSession]);

  const switchAccount = useCallback(
    (accountId: string) => {
      const found = loadAccounts().find((a) => a.id === accountId);
      if (!found) return;
      setActiveUserId(found.id);
      loadLocalGuestSession(found);
    },
    [loadLocalGuestSession]
  );

  const logout = useCallback(async () => {
    if (dirtyRef.current && tokenRef.current && userRef.current?.isCloud) {
      await flushCloudSync(false);
    }
    const tok = tokenRef.current;
    if (tok) {
      void cloudLogout(tok);
    }
    tokenRef.current = null;
    userRef.current = null;
    dirtyRef.current = false;
    setCloudToken(null);
    setCachedCloudUser(null);
    setActiveUserId(null);
    setCurrentUser(null);
    setSyncStatus('idle');
    setLastSyncedAt(null);
  }, [flushCloudSync]);

  const updateProfile = useCallback(
    async (patch: ProfilePatch): Promise<{ ok: boolean; error?: string }> => {
      const usr = userRef.current;
      if (!usr) return { ok: false, error: '尚未登录' };

      if (usr.isCloud && tokenRef.current) {
        const res = await cloudUpdateProfile(tokenRef.current, patch);
        if (!res.ok) return { ok: false, error: res.error };
        const updatedUser: UserAccount = { ...res.user, isCloud: true, isGuest: false };
        userRef.current = updatedUser;
        setCachedCloudUser(updatedUser);
        setCurrentUser(updatedUser);
        return { ok: true };
      }

      // Guest local profile update
      const nextUser: UserAccount = {
        ...usr,
        displayName: patch.displayName?.trim() || usr.displayName,
        targetRole: patch.targetRole !== undefined ? patch.targetRole.trim() : usr.targetRole,
        bio: patch.bio !== undefined ? patch.bio.trim() : usr.bio,
        avatarColor: patch.avatarColor || usr.avatarColor,
      };
      const updated = loadAccounts().map((a) => (a.id === usr.id ? nextUser : a));
      saveAccounts(updated);
      setAccounts(updated);
      userRef.current = nextUser;
      setCurrentUser(nextUser);
      return { ok: true };
    },
    []
  );

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!tokenRef.current || !userRef.current?.isCloud) {
        return { ok: false, error: '游客账号不支持修改密码，请先注册云端账号' };
      }
      const res = await cloudChangePassword(tokenRef.current, oldPassword, newPassword);
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true };
    },
    []
  );

  const updateDisplayName = useCallback(
    (name: string) => {
      if (!name.trim()) return;
      void updateProfile({ displayName: name.trim() });
    },
    [updateProfile]
  );

  const openSettings = useCallback((tab: SettingsTab = 'profile') => {
    setSettingsInitialTab(tab);
    setSettingsModalOpen(true);
  }, []);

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
      if (userRef.current) {
        saveLocalAiKey(userRef.current.id, cfg.apiKey || '');
      }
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
        ? {
            username: currentUser.username,
            displayName: currentUser.displayName,
            targetRole: currentUser.targetRole || '',
            bio: currentUser.bio || '',
          }
        : null,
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
        mutateWorkspace((prev) =>
          normalizeWorkspace(incoming, incoming.aiConfig?.apiKey || prev.aiConfig.apiKey)
        );
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error: `JSON 解析失败：${e instanceof Error ? e.message : String(e)}`,
        };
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
        authLoading,
        syncStatus,
        lastSyncedAt,
        syncNow,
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
        settingsInitialTab,
        setSettingsModalOpen,
        openSettings,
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
        updateProfile,
        changePassword,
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
