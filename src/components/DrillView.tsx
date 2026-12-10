import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  HelpCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  XCircle,
} from 'lucide-react';
import { useApp, type DrillLaunchPreset } from '../context/AppContext';
import type { Question } from '../types';
import { formatPlainPreview, RichText } from '../utils/markdown';
import { todayStr } from '../utils/storage';

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface SessionResult {
  uid: string;
  rating: 'wrong' | 'fuzzy' | 'good';
}

export const DrillView: React.FC = () => {
  const {
    dataset,
    questionMap,
    workspace,
    drillPreset,
    clearDrillPreset,
    setDrillActiveUid,
    aiDrawerOpen,
    rateQuestion,
    askAi,
    openInStudy,
  } = useApp();

  const [customGroup, setCustomGroup] = useState('all');
  const [customModule, setCustomModule] = useState('all');
  const [customKind, setCustomKind] = useState<'all' | 'mcq' | 'qa'>('all');
  const [customCount, setCustomCount] = useState(20);
  const [customShuffle, setCustomShuffle] = useState(true);

  const [queue, setQueue] = useState<Question[]>([]);
  const [sessionTitle, setSessionTitle] = useState('');
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [userDraft, setUserDraft] = useState('');
  const [pickedKeys, setPickedKeys] = useState<string[]>([]);
  const [mcqOutcome, setMcqOutcome] = useState<'correct' | 'wrong' | null>(null);
  const [results, setResults] = useState<SessionResult[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState(false);

  const today = todayStr(0);

  const visibleModules = useMemo(() => {
    if (customGroup === 'all') return dataset.modules;
    return dataset.groups.find((g) => g.id === customGroup)?.modules || dataset.modules;
  }, [customGroup, dataset.groups, dataset.modules]);

  const counts = useMemo(() => {
    const highFreq = dataset.questions.filter((q) => q.stars === 3).length;
    const wrong = dataset.questions.filter((q) => workspace.progress[q.uid]?.inWrongBook).length;
    const due = dataset.questions.filter((q) => {
      const p = workspace.progress[q.uid];
      return p && p.status !== 'new' && p.nextReviewDate <= today;
    }).length;
    return { highFreq, wrong, due };
  }, [dataset.questions, today, workspace.progress]);

  const startSession = (preset: DrillLaunchPreset) => {
    let pool: Question[] = [];
    let label = preset.label || '刷题';

    if (preset.uidList && preset.uidList.length > 0) {
      pool = preset.uidList
        .map((id) => questionMap.get(id))
        .filter((x): x is Question => Boolean(x));
    } else if (preset.mode === 'high_freq') {
      pool = dataset.questions.filter((q) => q.stars === 3);
      label = preset.label || '高频冲刺';
    } else if (preset.mode === 'wrong_book') {
      pool = dataset.questions.filter((q) => workspace.progress[q.uid]?.inWrongBook);
      label = preset.label || '错题消灭';
    } else if (preset.mode === 'due_review') {
      pool = dataset.questions.filter((q) => {
        const p = workspace.progress[q.uid];
        return p && (p.inWrongBook || (p.status !== 'new' && p.nextReviewDate <= today));
      });
      if (pool.length === 0) {
        pool = dataset.questions.filter((q) => q.stars === 3);
        label = '高频冲刺';
      } else {
        label = preset.label || '到期复习';
      }
    } else if (preset.mode === 'mock_exam') {
      const core = dataset.questions.filter((q) => q.stars >= 2);
      pool = shuffleArray(core).slice(0, preset.count || 15);
      label = preset.label || '模拟考挑战';
    } else {
      const groupSet =
        preset.groupId && preset.groupId !== 'all'
          ? new Set(dataset.groups.find((g) => g.id === preset.groupId)?.modules || [])
          : null;
      pool = dataset.questions.filter((q) => {
        if (groupSet && !groupSet.has(q.module)) return false;
        if (preset.module && preset.module !== 'all' && q.module !== preset.module) return false;
        if (preset.kind && preset.kind !== 'all' && q.kind !== preset.kind) return false;
        return true;
      });
    }

    if (pool.length === 0) {
      alert('当前范围内没有题目。');
      return;
    }

    if (preset.shuffle !== false && preset.mode !== 'mock_exam') {
      pool = shuffleArray(pool);
    }
    const count = preset.count || 20;
    const finalQueue = count > 0 ? pool.slice(0, count) : pool;

    setQueue(finalQueue);
    setSessionTitle(label);
    setIndex(0);
    setRevealed(false);
    setUserDraft('');
    setPickedKeys([]);
    setMcqOutcome(null);
    setResults([]);
    setElapsedSec(0);
    setFinished(false);
  };

  useEffect(() => {
    if (!drillPreset) return;
    startSession(drillPreset);
    clearDrillPreset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillPreset]);

  const currentQuestion = queue[index] || null;

  useEffect(() => {
    setDrillActiveUid(currentQuestion && !finished ? currentQuestion.uid : null);
    return () => setDrillActiveUid(null);
  }, [currentQuestion, finished, setDrillActiveUid]);

  useEffect(() => {
    if (queue.length === 0 || finished) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [queue.length, finished]);

  const correctAnswerStr = useMemo(() => {
    if (!currentQuestion || currentQuestion.kind !== 'mcq') return '';
    return currentQuestion.answer
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .split('')
      .sort()
      .join('');
  }, [currentQuestion]);

  const correctSet = useMemo(() => new Set(correctAnswerStr.split('')), [correctAnswerStr]);

  const checkMcqAnswer = (keys: string[]) => {
    if (!currentQuestion) return;
    const chosen = [...keys].sort().join('');
    setMcqOutcome(chosen === correctAnswerStr ? 'correct' : 'wrong');
    setRevealed(true);
  };

  const handlePickOption = (key: string) => {
    if (!currentQuestion || revealed) return;
    if (!currentQuestion.multi) {
      setPickedKeys([key]);
      checkMcqAnswer([key]);
    } else {
      setPickedKeys((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()
      );
    }
  };

  const submitRating = (rating: 'wrong' | 'fuzzy' | 'good') => {
    if (!currentQuestion) return;
    rateQuestion(currentQuestion.uid, rating);
    const nextRes = [...results, { uid: currentQuestion.uid, rating }];
    setResults(nextRes);
    if (index + 1 >= queue.length) {
      setFinished(true);
    } else {
      setIndex(index + 1);
      setRevealed(false);
      setUserDraft('');
      setPickedKeys([]);
      setMcqOutcome(null);
    }
  };

  // Keyboard shortcuts: A/B/C/D for MCQ, Space to reveal, 1/2/3 to rate
  useEffect(() => {
    if (queue.length === 0 || finished || !currentQuestion) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') return;
      const upper = e.key.toUpperCase();
      if (!revealed) {
        if (
          currentQuestion.kind === 'mcq' &&
          currentQuestion.options.some((o) => o.key === upper)
        ) {
          e.preventDefault();
          handlePickOption(upper);
        } else if (e.code === 'Space') {
          e.preventDefault();
          if (currentQuestion.kind === 'mcq' && currentQuestion.multi && pickedKeys.length > 0) {
            checkMcqAnswer(pickedKeys);
          } else {
            setRevealed(true);
          }
        }
      } else {
        if (e.key === '1') submitRating('wrong');
        else if (e.key === '2') submitRating('fuzzy');
        else if (e.key === '3') submitRating('good');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.length, finished, revealed, index, results, pickedKeys, currentQuestion]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // 1) Launcher
  if (queue.length === 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 pb-24 pt-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
            刷题模式
          </h1>
          <div className="hidden items-center gap-1.5 text-[11px] text-zinc-400 sm:flex">
            <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono dark:border-zinc-700 dark:bg-zinc-900">
              A–D
            </kbd>
            <span>答题</span>
            <kbd className="ml-1 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono dark:border-zinc-700 dark:bg-zinc-900">
              Space
            </kbd>
            <span>翻面</span>
            <kbd className="ml-1 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono dark:border-zinc-700 dark:bg-zinc-900">
              1 / 2 / 3
            </kbd>
            <span>自评</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => startSession({ mode: 'high_freq', count: 20, shuffle: true })}
            className="group flex items-center justify-between rounded-2xl bg-zinc-900 p-5 text-left text-white transition hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <div>
              <div className="flex items-center gap-2 text-base font-bold">
                <Flame className="h-4 w-4 text-orange-400 dark:text-white" /> 高频必背冲刺
              </div>
              <div className="mt-1 text-xs text-zinc-400 dark:text-blue-100">
                随机 20 题 · 题池 {counts.highFreq}
              </div>
            </div>
            <Play className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-white" />
          </button>

          <button
            type="button"
            onClick={() => startSession({ mode: 'mock_exam', count: 15 })}
            className="group flex items-center justify-between rounded-2xl border border-zinc-200/90 bg-white p-5 text-left shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div>
              <div className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-white">
                <Timer className="h-4 w-4 text-purple-500" /> 全流程模拟考
              </div>
              <div className="mt-1 text-xs text-zinc-400">选择 + 问答 · 15 题计时</div>
            </div>
            <Play className="h-4 w-4 text-zinc-400 transition group-hover:text-zinc-900 dark:group-hover:text-white" />
          </button>

          <button
            type="button"
            onClick={() => startSession({ mode: 'wrong_book', count: 30, shuffle: false })}
            className="group flex items-center justify-between rounded-2xl border border-zinc-200/90 bg-white p-5 text-left shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition hover:border-rose-300 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div>
              <div className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-white">
                <AlertTriangle className="h-4 w-4 text-rose-500" /> 错题本消灭
              </div>
              <div className="mt-1 text-xs text-rose-500">待攻克 {counts.wrong} 题</div>
            </div>
            <Play className="h-4 w-4 text-zinc-400 transition group-hover:text-rose-500" />
          </button>

          <button
            type="button"
            onClick={() => startSession({ mode: 'due_review', count: 25, shuffle: false })}
            className="group flex items-center justify-between rounded-2xl border border-zinc-200/90 bg-white p-5 text-left shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition hover:border-amber-300 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div>
              <div className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-white">
                <RefreshCw className="h-4 w-4 text-amber-500" /> 智能遗忘复习
              </div>
              <div className="mt-1 text-xs text-zinc-400">今日到期 {counts.due} 题</div>
            </div>
            <Play className="h-4 w-4 text-zinc-400 transition group-hover:text-amber-500" />
          </button>
        </div>

        {/* Custom Knowledge-Tree Selector */}
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-3 text-xs font-semibold text-zinc-500">按知识板块自定义刷题</div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
            <select
              value={customGroup}
              onChange={(e) => {
                setCustomGroup(e.target.value);
                setCustomModule('all');
              }}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="all">全部阶段</option>
              {dataset.groups.map((g, i) => (
                <option key={g.id} value={g.id}>
                  0{i + 1}. {g.label}
                </option>
              ))}
            </select>

            <select
              value={customModule}
              onChange={(e) => setCustomModule(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="all">全部板块</option>
              {visibleModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={customKind}
              onChange={(e) => setCustomKind(e.target.value as typeof customKind)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="all">全部题型</option>
              <option value="mcq">仅选择题（笔试）</option>
              <option value="qa">仅问答题（面试）</option>
            </select>

            <select
              value={customCount}
              onChange={(e) => setCustomCount(Number(e.target.value))}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value={10}>10 题</option>
              <option value={20}>20 题</option>
              <option value={50}>50 题</option>
              <option value={0}>全部</option>
            </select>

            <button
              type="button"
              onClick={() =>
                startSession({
                  mode: 'custom',
                  groupId: customGroup,
                  module: customModule,
                  kind: customKind,
                  count: customCount,
                  shuffle: customShuffle,
                  label:
                    customModule !== 'all'
                      ? customModule
                      : customGroup !== 'all'
                      ? dataset.groups.find((g) => g.id === customGroup)?.label
                      : '自定义训练',
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
            >
              <Play className="h-3.5 w-3.5" /> 开始
            </button>
          </div>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={customShuffle}
              onChange={(e) => setCustomShuffle(e.target.checked)}
              className="rounded"
            />
            随机乱序
          </label>
        </div>
      </div>
    );
  }

  // 2) Finished Summary
  if (finished) {
    const goodCount = results.filter((r) => r.rating === 'good').length;
    const fuzzyCount = results.filter((r) => r.rating === 'fuzzy').length;
    const wrongItems = results.filter((r) => r.rating === 'wrong');
    const score = Math.round(((goodCount + fuzzyCount * 0.5) / Math.max(1, results.length)) * 100);

    return (
      <div className="mx-auto max-w-xl px-4 pb-24 pt-12">
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-7 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <Award className="mx-auto h-10 w-10 text-emerald-500" />
          <h2 className="mt-3 text-xl font-bold text-zinc-900 dark:text-white">训练完成</h2>
          <p className="mt-1 text-xs text-zinc-400">
            {sessionTitle} · {formatTime(elapsedSec)}
          </p>

          <div className="mt-6 grid grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/70">
              <div className="text-lg font-bold text-blue-600 dark:text-blue-400">{score}</div>
              <div className="text-[11px] text-zinc-400">得分</div>
            </div>
            <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/70">
              <div className="text-lg font-bold text-emerald-600">{goodCount}</div>
              <div className="text-[11px] text-zinc-400">掌握</div>
            </div>
            <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/70">
              <div className="text-lg font-bold text-amber-500">{fuzzyCount}</div>
              <div className="text-[11px] text-zinc-400">模糊</div>
            </div>
            <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/70">
              <div className="text-lg font-bold text-rose-500">{wrongItems.length}</div>
              <div className="text-[11px] text-zinc-400">错题</div>
            </div>
          </div>

          {wrongItems.length > 0 && (
            <div className="mt-5 max-h-48 space-y-1.5 overflow-y-auto text-left">
              {wrongItems.map((w) => {
                const q = questionMap.get(w.uid);
                if (!q) return null;
                return (
                  <button
                    key={w.uid}
                    type="button"
                    onClick={() => openInStudy(w.uid)}
                    className="flex w-full items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <span className="truncate">{q.qid} {formatPlainPreview(q.title)}</span>
                    <span className="ml-2 shrink-0 text-[11px]">查看</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {wrongItems.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  startSession({
                    mode: 'custom',
                    uidList: wrongItems.map((w) => w.uid),
                    count: wrongItems.length,
                    shuffle: false,
                    label: '重刷本轮错题',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <RotateCcw className="h-3.5 w-3.5" /> 重刷错题 ({wrongItems.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setQueue([])}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
            >
              返回
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3) Active Drill Stage
  const progressPct = Math.round(((index + (revealed ? 0.5 : 0)) / queue.length) * 100);

  return (
    <div
      className={`w-full max-w-[740px] space-y-4 px-4 pb-28 pt-6 transition-[margin] duration-200 sm:px-6 ${
        aiDrawerOpen ? 'mx-auto lg:ml-10 lg:mr-auto' : 'mx-auto'
      }`}
    >
      <div className="flex items-center justify-between text-xs text-zinc-500">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQueue([])}
            className="rounded-lg px-2 py-1 hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            ← 退出
          </button>
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">{sessionTitle}</span>
        </div>

        <div className="flex items-center gap-3 font-mono">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> {formatTime(elapsedSec)}
          </span>
          <span>
            {index + 1}/{queue.length}
          </span>
        </div>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {currentQuestion && (
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-zinc-400">{currentQuestion.qid}</span>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                {currentQuestion.module}
              </span>
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {currentQuestion.kind === 'mcq'
                  ? currentQuestion.multi
                    ? '多选'
                    : '单选'
                  : '问答'}
              </span>
              <span className="text-amber-500">{'★'.repeat(currentQuestion.stars)}</span>
            </div>
            <button
              type="button"
              onClick={() => openInStudy(currentQuestion.uid)}
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-blue-600"
            >
              <BookOpen className="h-3.5 w-3.5" /> 精读
            </button>
          </div>

          <h1 className="mt-4 text-xl font-bold leading-snug text-zinc-900 dark:text-white">
            <RichText content={currentQuestion.title} />
          </h1>

          {/* MCQ Interactive Choices vs QA Draft Box */}
          {currentQuestion.kind === 'mcq' && currentQuestion.options.length > 0 ? (
            <div className="mt-5 space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const picked = pickedKeys.includes(opt.key);
                const isCorrect = correctSet.has(opt.key);
                let cls =
                  'border-zinc-200/90 bg-zinc-50/50 text-zinc-800 hover:border-blue-400 hover:bg-blue-50/40 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-200';
                if (revealed) {
                  if (isCorrect) {
                    cls =
                      'border-emerald-500 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500/70 dark:bg-emerald-950/40 dark:text-emerald-100';
                  } else if (picked && !isCorrect) {
                    cls =
                      'border-rose-400 bg-rose-50/90 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200';
                  }
                } else if (picked) {
                  cls =
                    'border-blue-500 bg-blue-50/80 text-blue-950 ring-1 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-100';
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handlePickOption(opt.key)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${cls}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white font-mono text-xs font-bold text-zinc-700 shadow-2xs ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700">
                        {opt.key}
                      </span>
                      <span className="leading-relaxed">
                        <RichText content={opt.text} />
                      </span>
                    </div>
                    {revealed && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    {revealed && picked && !isCorrect && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                  </button>
                );
              })}

              {!revealed && (
                <div className="flex gap-2.5 pt-2">
                  {currentQuestion.multi && (
                    <button
                      type="button"
                      disabled={pickedKeys.length === 0}
                      onClick={() => checkMcqAnswer(pickedKeys)}
                      className="flex-1 rounded-xl bg-zinc-900 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-blue-600"
                    >
                      提交多选（Space）
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRevealed(true)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 ${
                      currentQuestion.multi ? '' : 'w-full'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" /> 直接看解析（Space）
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <textarea
                rows={3}
                value={userDraft}
                onChange={(e) => setUserDraft(e.target.value)}
                placeholder="写下你的回答思路（可选）..."
                className="mt-5 w-full resize-none rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3 text-sm text-zinc-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-100"
              />
              {!revealed && (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Eye className="h-4 w-4" /> 查看答案（Space）
                </button>
              )}
            </>
          )}

          {revealed && (
            <div className="mt-6 space-y-5">
              {mcqOutcome && (
                <div
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    mcqOutcome === 'correct'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  <span>
                    {mcqOutcome === 'correct'
                      ? `回答正确（${correctAnswerStr}）`
                      : `回答有误 · 你选了 ${pickedKeys.join('') || '未选'} · 正确答案：${correctAnswerStr}`}
                  </span>
                </div>
              )}

              {currentQuestion.kind === 'qa' && currentQuestion.answer && (
                <div className="inline-flex rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  参考答案：{currentQuestion.answer}
                </div>
              )}

              <div className="border-l-[3px] border-zinc-300 pl-4 dark:border-zinc-700">
                <div className="mb-1 text-xs font-semibold text-zinc-400">大白话秒懂</div>
                <RichText
                  content={currentQuestion.plain}
                  className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
                />
              </div>

              <div className="rounded-xl border-l-[3px] border-blue-600 bg-blue-50/40 py-3 pl-4 pr-4 dark:bg-blue-950/20">
                <div className="mb-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {currentQuestion.kind === 'mcq' ? '考点总结' : '面试标准口播'}
                </div>
                <RichText
                  content={currentQuestion.oral}
                  className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    askAi(
                      currentQuestion.uid,
                      userDraft.trim()
                        ? `我的回答：“${userDraft.trim()}”。请按面试官标准打分、指出漏点并润色。`
                        : mcqOutcome === 'wrong'
                        ? `我刚才错选了 ${pickedKeys.join('')}，请帮我讲清为什么我选的选项是错的、正确答案为什么对。`
                        : '用更通俗的例子帮我记住这题。',
                      undefined,
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {userDraft.trim()
                    ? 'AI 点评我的回答'
                    : mcqOutcome === 'wrong'
                    ? '让 AI 拆解错因'
                    : '问 AI 助教'}
                </button>
              </div>

              {/* Sticky Bottom Rating Bar */}
              <div className="sticky bottom-3 z-10 grid grid-cols-3 gap-2.5 rounded-2xl border border-zinc-200/90 bg-white/95 p-2.5 shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/95">
                <button
                  type="button"
                  onClick={() => submitRating('wrong')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                    mcqOutcome === 'wrong'
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" /> [1] 不会
                </button>

                <button
                  type="button"
                  onClick={() => submitRating('fuzzy')}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 py-2.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> [2] 模糊
                </button>

                <button
                  type="button"
                  onClick={() => submitRating('good')}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> [3] 掌握
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
