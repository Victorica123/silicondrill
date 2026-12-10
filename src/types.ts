export interface QuestionOption {
  key: string;
  text: string;
}

export interface Question {
  uid: string;
  qid: string;
  kind: 'mcq' | 'qa';
  multi: boolean;
  title: string;
  options: QuestionOption[];
  answer: string;
  module: string;
  stars: 1 | 2 | 3;
  plain: string;
  oral: string;
}

export interface KnowledgeGroup {
  id: string;
  label: string;
  modules: string[];
}

export interface QuestionDataset {
  version: string;
  total: number;
  groups: KnowledgeGroup[];
  modules: string[];
  questions: Question[];
}

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  targetRole?: string;
  bio?: string;
  passwordHash?: string;
  isGuest?: boolean;
  isCloud?: boolean;
  avatarColor: string;
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'local';

export type MasteryStatus = 'new' | 'learning' | 'mastered';

export interface QuestionProgress {
  status: MasteryStatus;
  wrongCount: number;
  rightCount: number;
  inWrongBook: boolean;
  starred: boolean;
  easeFactor: number;
  intervalDays: number;
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedAt: string; // ISO string
  lastResult?: 'wrong' | 'fuzzy' | 'good';
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  studiedIds: string[];
  practicedCount: number;
  wrongIds: string[];
  masteredIds: string[];
}

export type HighlightColor = 'yellow' | 'rose' | 'blue';

export interface TextHighlight {
  id: string;
  section: 'title' | 'plain' | 'oral';
  text: string;
  color: HighlightColor;
  note?: string;
  createdAt: string;
}

export interface QuestionAnnotation {
  highlights: TextHighlight[];
  personalNote: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  quotedText?: string;
  ts: number;
}

export interface AiConfig {
  providerPreset: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  dailyGoal: number;
  fontSize: 'sm' | 'md' | 'lg';
}

export interface UserWorkspaceData {
  schemaVersion: 1;
  progress: Record<string, QuestionProgress>;
  dailyLogs: Record<string, DailyLog>;
  annotations: Record<string, QuestionAnnotation>;
  aiChats: Record<string, ChatMessage[]>;
  aiConfig: AiConfig;
  settings: UserSettings;
  lastQuestionUid?: string;
}

export type ActiveTab = 'dashboard' | 'study' | 'drill' | 'notebook';
