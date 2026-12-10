import type {
  AiConfig,
  DailyLog,
  QuestionProgress,
  UserAccount,
  UserWorkspaceData,
} from '../types';

const ACCOUNTS_KEY = 'silicondrill_accounts_v1';
const ACTIVE_USER_KEY = 'silicondrill_active_user_v1';
const workspaceKey = (userId: string) => `silicondrill_ws_${userId}_v1`;
const aiKeyStorageKey = (userId: string) => `silicondrill_aikey_${userId}_v1`;

export function loadLocalAiKey(userId: string): string {
  try {
    return localStorage.getItem(aiKeyStorageKey(userId)) || '';
  } catch {
    return '';
  }
}

export function saveLocalAiKey(userId: string, apiKey: string): void {
  try {
    if (apiKey) {
      localStorage.setItem(aiKeyStorageKey(userId), apiKey);
    } else {
      localStorage.removeItem(aiKeyStorageKey(userId));
    }
  } catch {
    // ignore
  }
}

export function normalizeWorkspace(
  incoming: Partial<UserWorkspaceData> | null | undefined,
  localApiKey = ''
): UserWorkspaceData {
  const base = defaultWorkspace();
  if (!incoming || typeof incoming !== 'object') {
    return {
      ...base,
      aiConfig: { ...base.aiConfig, apiKey: localApiKey },
    };
  }
  return {
    ...base,
    ...incoming,
    progress: incoming.progress && typeof incoming.progress === 'object' ? incoming.progress : {},
    dailyLogs: incoming.dailyLogs && typeof incoming.dailyLogs === 'object' ? incoming.dailyLogs : {},
    annotations:
      incoming.annotations && typeof incoming.annotations === 'object' ? incoming.annotations : {},
    aiChats: incoming.aiChats && typeof incoming.aiChats === 'object' ? incoming.aiChats : {},
    aiConfig: {
      ...base.aiConfig,
      ...(incoming.aiConfig || {}),
      apiKey: localApiKey || incoming.aiConfig?.apiKey || '',
    },
    settings: {
      ...base.settings,
      ...(incoming.settings || {}),
    },
  };
}

export function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function sha256Hex(input: string): Promise<string> {
  if (!input) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback simple hash if non-secure context
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

const AVATAR_COLORS = [
  '#2557d6',
  '#0f766e',
  '#7c3aed',
  '#c2410c',
  '#be123c',
  '#1d4ed8',
  '#047857',
];

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as UserAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: UserAccount[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getActiveUserId(): string | null {
  return localStorage.getItem(ACTIVE_USER_KEY);
}

export function setActiveUserId(userId: string | null): void {
  if (userId) {
    localStorage.setItem(ACTIVE_USER_KEY, userId);
  } else {
    localStorage.removeItem(ACTIVE_USER_KEY);
  }
}

export async function registerLocalAccount(
  username: string,
  password: string,
  displayName?: string
): Promise<{ ok: true; account: UserAccount } | { ok: false; error: string }> {
  const cleanUser = username.trim();
  if (!cleanUser || cleanUser.length < 2) {
    return { ok: false, error: '用户名至少需要 2 个字符' };
  }
  const accounts = loadAccounts();
  if (accounts.some((a) => a.username.toLowerCase() === cleanUser.toLowerCase())) {
    return { ok: false, error: '该本地账号已存在，请直接登录或换个用户名' };
  }
  const hash = await sha256Hex(password);
  const account: UserAccount = {
    id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    username: cleanUser,
    displayName: (displayName || cleanUser).trim(),
    passwordHash: hash,
    avatarColor: AVATAR_COLORS[accounts.length % AVATAR_COLORS.length],
    createdAt: new Date().toISOString(),
  };
  saveAccounts([...accounts, account]);
  setActiveUserId(account.id);
  return { ok: true, account };
}

export async function loginLocalAccount(
  username: string,
  password: string
): Promise<{ ok: true; account: UserAccount } | { ok: false; error: string }> {
  const cleanUser = username.trim();
  const accounts = loadAccounts();
  const found = accounts.find((a) => a.username.toLowerCase() === cleanUser.toLowerCase());
  if (!found) {
    return { ok: false, error: '本地未找到该账号，请先注册或使用访客模式' };
  }
  if (found.passwordHash) {
    const hash = await sha256Hex(password);
    if (hash !== found.passwordHash) {
      return { ok: false, error: '本地口令不正确' };
    }
  }
  setActiveUserId(found.id);
  return { ok: true, account: found };
}

export function ensureGuestAccount(): UserAccount {
  const accounts = loadAccounts();
  const existing = accounts.find((a) => a.isGuest);
  if (existing) {
    setActiveUserId(existing.id);
    return existing;
  }
  const guest: UserAccount = {
    id: 'guest_local',
    username: 'guest',
    displayName: '访客同学',
    passwordHash: '',
    isGuest: true,
    avatarColor: '#1d3557',
    createdAt: new Date().toISOString(),
  };
  saveAccounts([...accounts, guest]);
  setActiveUserId(guest.id);
  return guest;
}

export function defaultAiConfig(): AiConfig {
  return {
    providerPreset: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    temperature: 0.4,
  };
}

export function defaultWorkspace(): UserWorkspaceData {
  return {
    schemaVersion: 1,
    progress: {},
    dailyLogs: {},
    annotations: {},
    aiChats: {},
    aiConfig: defaultAiConfig(),
    settings: {
      theme: 'light',
      dailyGoal: 20,
      fontSize: 'md',
    },
  };
}

export function loadWorkspace(userId: string): UserWorkspaceData {
  try {
    const raw = localStorage.getItem(workspaceKey(userId));
    if (!raw) return defaultWorkspace();
    const parsed = JSON.parse(raw) as Partial<UserWorkspaceData>;
    return {
      ...defaultWorkspace(),
      ...parsed,
      aiConfig: { ...defaultAiConfig(), ...(parsed.aiConfig || {}) },
      settings: { ...defaultWorkspace().settings, ...(parsed.settings || {}) },
    };
  } catch {
    return defaultWorkspace();
  }
}

export function saveWorkspace(userId: string, data: UserWorkspaceData): void {
  try {
    localStorage.setItem(workspaceKey(userId), JSON.stringify(data));
  } catch (err) {
    console.warn('LocalStorage quota warning:', err);
  }
}

/**
 * Lightweight SM-2 spaced repetition rating updater
 */
export function applyRating(
  prev: QuestionProgress | undefined,
  rating: 'wrong' | 'fuzzy' | 'good'
): QuestionProgress {
  const now = new Date().toISOString();
  const base: QuestionProgress = prev || {
    status: 'new',
    wrongCount: 0,
    rightCount: 0,
    inWrongBook: false,
    starred: false,
    easeFactor: 2.5,
    intervalDays: 0,
    nextReviewDate: todayStr(0),
    lastReviewedAt: now,
  };

  if (rating === 'wrong') {
    return {
      ...base,
      status: 'learning',
      wrongCount: base.wrongCount + 1,
      inWrongBook: true,
      easeFactor: Math.max(1.3, Number((base.easeFactor - 0.25).toFixed(2))),
      intervalDays: 1,
      nextReviewDate: todayStr(1),
      lastReviewedAt: now,
      lastResult: 'wrong',
    };
  }

  if (rating === 'fuzzy') {
    const nextInterval = base.intervalDays <= 1 ? 1 : Math.max(2, Math.round(base.intervalDays * 0.8));
    return {
      ...base,
      status: 'learning',
      rightCount: base.rightCount + 1,
      inWrongBook: base.inWrongBook,
      easeFactor: Math.max(1.4, Number((base.easeFactor - 0.1).toFixed(2))),
      intervalDays: nextInterval,
      nextReviewDate: todayStr(nextInterval),
      lastReviewedAt: now,
      lastResult: 'fuzzy',
    };
  }

  // rating === 'good'
  const nextInterval =
    base.intervalDays === 0
      ? 2
      : base.intervalDays === 1
      ? 4
      : Math.min(45, Math.round(base.intervalDays * base.easeFactor));
  return {
    ...base,
    status: 'mastered',
    rightCount: base.rightCount + 1,
    inWrongBook: false,
    easeFactor: Math.min(3.0, Number((base.easeFactor + 0.1).toFixed(2))),
    intervalDays: nextInterval,
    nextReviewDate: todayStr(nextInterval),
    lastReviewedAt: now,
    lastResult: 'good',
  };
}

export function upsertDailyLog(
  logs: Record<string, DailyLog>,
  uid: string,
  rating: 'wrong' | 'fuzzy' | 'good' | 'view'
): Record<string, DailyLog> {
  const key = todayStr(0);
  const cur: DailyLog = logs[key] || {
    date: key,
    studiedIds: [],
    practicedCount: 0,
    wrongIds: [],
    masteredIds: [],
  };

  const studied = cur.studiedIds.includes(uid) ? cur.studiedIds : [...cur.studiedIds, uid];
  const wrongIds =
    rating === 'wrong'
      ? cur.wrongIds.includes(uid)
        ? cur.wrongIds
        : [...cur.wrongIds, uid]
      : cur.wrongIds;
  const masteredIds =
    rating === 'good'
      ? cur.masteredIds.includes(uid)
        ? cur.masteredIds
        : [...cur.masteredIds, uid]
      : cur.masteredIds;

  return {
    ...logs,
    [key]: {
      ...cur,
      studiedIds: studied,
      practicedCount: rating === 'view' ? cur.practicedCount : cur.practicedCount + 1,
      wrongIds,
      masteredIds,
    },
  };
}

export function calcStreak(logs: Record<string, DailyLog>): number {
  let streak = 0;
  let offset = 0;
  // Allow streak to stay alive if user hasn't studied yet today but did yesterday
  const todayLog = logs[todayStr(0)];
  if (!todayLog || (todayLog.studiedIds.length === 0 && todayLog.practicedCount === 0)) {
    offset = -1;
  }
  while (true) {
    const key = todayStr(offset);
    const l = logs[key];
    if (l && (l.studiedIds.length > 0 || l.practicedCount > 0)) {
      streak++;
      offset--;
    } else {
      break;
    }
  }
  return streak;
}
