import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Highlighter,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { HighlightColor, TextHighlight } from '../types';
import { formatPlainPreview, RichText } from '../utils/markdown';

interface SelectionPopover {
  text: string;
  section: 'title' | 'plain' | 'oral';
  x: number;
  y: number;
}

export const StudyView: React.FC = () => {
  const {
    dataset,
    questionMap,
    workspace,
    selectedUid,
    setSelectedUid,
    studyFilterGroup,
    setStudyFilterGroup,
    studyFilterModule,
    setStudyFilterModule,
    studyFilterKind,
    setStudyFilterKind,
    aiDrawerOpen,
    askAi,
    rateQuestion,
    markStudied,
    toggleStar,
    toggleWrongBook,
    addHighlight,
    updateHighlightNote,
    removeHighlight,
    savePersonalNote,
    updateSettings,
  } = useApp();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [starFilter, setStarFilter] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'todo' | 'wrong' | 'annotated' | 'mastered'
  >('all');
  const [popover, setPopover] = useState<SelectionPopover | null>(null);
  const [editingHl, setEditingHl] = useState<TextHighlight | null>(null);
  const [hlNoteDraft, setHlNoteDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSavedFlag, setNoteSavedFlag] = useState(false);

  // Interactive self-check for MCQ right inside Study Mode
  const [pickedKeys, setPickedKeys] = useState<string[]>([]);
  const [checkedMcq, setCheckedMcq] = useState<boolean>(false);

  const visibleModules = useMemo(() => {
    if (studyFilterGroup === 'all') return dataset.modules;
    return dataset.groups.find((g) => g.id === studyFilterGroup)?.modules || dataset.modules;
  }, [dataset.groups, dataset.modules, studyFilterGroup]);

  const filteredQuestions = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const groupModSet =
      studyFilterGroup === 'all'
        ? null
        : new Set(dataset.groups.find((g) => g.id === studyFilterGroup)?.modules || []);

    return dataset.questions.filter((q) => {
      if (groupModSet && !groupModSet.has(q.module)) return false;
      if (studyFilterModule !== 'all' && q.module !== studyFilterModule) return false;
      if (studyFilterKind !== 'all' && q.kind !== studyFilterKind) return false;
      if (starFilter && q.stars !== starFilter) return false;
      const p = workspace.progress[q.uid];
      const ann = workspace.annotations[q.uid];
      if (statusFilter === 'mastered' && p?.status !== 'mastered') return false;
      if (statusFilter === 'todo' && p?.status === 'mastered') return false;
      if (statusFilter === 'wrong' && !p?.inWrongBook) return false;
      if (
        statusFilter === 'annotated' &&
        (!ann || (ann.highlights.length === 0 && !ann.personalNote.trim()))
      ) {
        return false;
      }
      if (qLower) {
        const hay = `${q.qid} ${q.title} ${q.plain} ${q.oral} ${q.module}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [
    dataset.groups,
    dataset.questions,
    search,
    starFilter,
    statusFilter,
    studyFilterGroup,
    studyFilterKind,
    studyFilterModule,
    workspace.annotations,
    workspace.progress,
  ]);

  const activeQuestion =
    questionMap.get(selectedUid) || filteredQuestions[0] || dataset.questions[0];

  const currentIdx = filteredQuestions.findIndex((q) => q.uid === activeQuestion?.uid);
  const currentProgress = activeQuestion ? workspace.progress[activeQuestion.uid] : undefined;
  const currentAnnotation = activeQuestion ? workspace.annotations[activeQuestion.uid] : undefined;

  useEffect(() => {
    if (!activeQuestion) return;
    setNoteDraft(workspace.annotations[activeQuestion.uid]?.personalNote || '');
    setPopover(null);
    setEditingHl(null);
    setPickedKeys([]);
    setCheckedMcq(false);
    markStudied(activeQuestion.uid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuestion?.uid]);

  useEffect(() => {
    const close = () => setPopover(null);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, []);

  useEffect(() => {
    if (aiDrawerOpen && window.innerWidth < 1420) {
      setSidebarOpen(false);
    }
  }, [aiDrawerOpen]);

  const handleTextMouseUp = (section: 'title' | 'plain' | 'oral') => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setPopover(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2 || text.length > 260) {
      setPopover(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setPopover({
      text,
      section,
      x: Math.min(window.innerWidth - 180, Math.max(150, rect.left + rect.width / 2)),
      y: Math.max(68, rect.top - 10),
    });
  };

  const applyHighlight = (color: HighlightColor, askNow = false, openNote = false) => {
    if (!popover || !activeQuestion) return;
    const hl = addHighlight(activeQuestion.uid, popover.section, popover.text, color);
    window.getSelection()?.removeAllRanges();
    const quotedText = popover.text;
    setPopover(null);
    if (openNote) {
      setEditingHl(hl);
      setHlNoteDraft('');
    }
    if (askNow) {
      askAi(activeQuestion.uid, '请通俗解释一下这个片段的核心原理。', quotedText, true);
    }
  };

  const handleSaveNote = () => {
    if (!activeQuestion) return;
    savePersonalNote(activeQuestion.uid, noteDraft);
    setNoteSavedFlag(true);
    setTimeout(() => setNoteSavedFlag(false), 1500);
  };

  const handlePickStudyOption = (key: string) => {
    if (!activeQuestion || checkedMcq) return;
    if (!activeQuestion.multi) {
      setPickedKeys([key]);
      setCheckedMcq(true);
    } else {
      setPickedKeys((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()
      );
    }
  };

  const fontClass =
    workspace.settings.fontSize === 'lg'
      ? 'text-[16.5px] leading-8'
      : workspace.settings.fontSize === 'sm'
      ? 'text-[14px] leading-6'
      : 'text-[15px] leading-[1.8]';

  const goPrev = () => {
    if (currentIdx > 0) setSelectedUid(filteredQuestions[currentIdx - 1].uid);
  };
  const goNext = () => {
    if (currentIdx >= 0 && currentIdx < filteredQuestions.length - 1) {
      setSelectedUid(filteredQuestions[currentIdx + 1].uid);
    }
  };

  const titleHighlights = (currentAnnotation?.highlights || []).filter((h) => h.section === 'title');
  const plainHighlights = (currentAnnotation?.highlights || []).filter((h) => h.section === 'plain');
  const oralHighlights = (currentAnnotation?.highlights || []).filter((h) => h.section === 'oral');

  const correctSet = useMemo(() => {
    if (!activeQuestion || activeQuestion.kind !== 'mcq') return new Set<string>();
    return new Set(activeQuestion.answer.toUpperCase().replace(/[^A-Z]/g, '').split(''));
  }, [activeQuestion]);

  return (
    <div className="flex h-[calc(100vh-56px)] overflow-hidden">
      {/* Left Knowledge-Tree Sidebar with spaced distinct cards */}
      {sidebarOpen && (
        <aside className="flex w-[264px] shrink-0 flex-col border-r border-zinc-200/80 bg-zinc-50/75 dark:border-zinc-800/80 dark:bg-[#0c0c0f]">
          <div className="space-y-2 border-b border-zinc-200/70 bg-white p-3 dark:border-zinc-800/80 dark:bg-[#0e0e11]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索题目 / 关键词"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/80 py-1.5 pl-8 pr-2.5 text-xs text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <select
              value={studyFilterGroup}
              onChange={(e) => {
                setStudyFilterGroup(e.target.value);
                setStudyFilterModule('all');
              }}
              className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <option value="all">全部阶段（数模电 → 前端 → 后端）</option>
              {dataset.groups.map((g, i) => (
                <option key={g.id} value={g.id}>
                  0{i + 1}. {g.label}
                </option>
              ))}
            </select>

            <select
              value={studyFilterModule}
              onChange={(e) => setStudyFilterModule(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-600 outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <option value="all">全部知识板块 ({visibleModules.length})</option>
              {visibleModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between gap-1">
              <div className="flex gap-0.5 rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-900">
                {(
                  [
                    ['all', '全部'],
                    ['mcq', '选择'],
                    ['qa', '问答'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStudyFilterKind(k)}
                    className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium transition ${
                      studyFilterKind === k
                        ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <select
                  value={starFilter}
                  onChange={(e) => setStarFilter(Number(e.target.value))}
                  className="bg-transparent text-[10.5px] text-zinc-500 outline-none dark:text-zinc-400"
                >
                  <option value={0}>全部星级</option>
                  <option value={3}>★★★</option>
                  <option value={2}>★★</option>
                  <option value={1}>★</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="bg-transparent text-[10.5px] font-medium text-zinc-500 outline-none dark:text-zinc-400"
                >
                  <option value="all">({filteredQuestions.length})</option>
                  <option value="todo">未掌握</option>
                  <option value="wrong">错题</option>
                  <option value="annotated">已标注</option>
                  <option value="mastered">已掌握</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
            {filteredQuestions.map((q) => {
              const isSelected = q.uid === activeQuestion?.uid;
              const p = workspace.progress[q.uid];
              const ann = workspace.annotations[q.uid];
              const hasHl = Boolean(ann && (ann.highlights.length > 0 || ann.personalNote.trim()));

              const dotColor = p?.inWrongBook
                ? 'bg-rose-500'
                : p?.status === 'mastered'
                ? 'bg-emerald-500'
                : p?.status === 'learning'
                ? 'bg-amber-400'
                : 'bg-zinc-300 dark:bg-zinc-700';

              return (
                <button
                  key={q.uid}
                  type="button"
                  onClick={() => setSelectedUid(q.uid)}
                  className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'border-blue-500/50 bg-blue-50/70 text-zinc-950 shadow-[0_1px_3px_rgba(37,99,235,0.08)] ring-1 ring-blue-500/15 dark:border-blue-500/50 dark:bg-blue-950/40 dark:text-white'
                      : 'border-zinc-200/75 bg-white text-zinc-700 shadow-[0_1px_2px_rgba(0,0,0,0.02)] hover:border-zinc-300 hover:bg-white dark:border-zinc-800/90 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[10.5px] text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <span className="font-mono font-medium">{q.qid}</span>
                        <span className="rounded bg-zinc-100 px-1 py-0 text-[9.5px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                          {q.kind === 'mcq' ? (q.multi ? '多选' : '单选') : '问答'}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        {hasHl && <Highlighter className="h-3 w-3 text-amber-500" />}
                        {p?.starred && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                      </span>
                    </div>
                    <div className="mt-1 line-clamp-2 text-[12.5px] font-medium leading-[1.45]">
                      {formatPlainPreview(q.title)}
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredQuestions.length === 0 && (
              <div className="py-12 text-center text-xs text-zinc-400">无匹配题目</div>
            )}
          </div>
        </aside>
      )}

      {/* Center Clean Editorial Reader — NEVER compresses width when AI opens */}
      <main className="relative flex-1 overflow-y-auto px-4 pb-24 pt-5">
        {popover && (
          <div
            style={{ left: popover.x, top: popover.y }}
            className="fixed z-50 flex -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-1.5 py-1 text-xs text-white shadow-2xl"
          >
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyHighlight('yellow', false, false);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-white/15"
            >
              <span className="h-2 w-2 rounded-full bg-yellow-400" /> 重点
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyHighlight('rose', false, false);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-white/15"
            >
              <span className="h-2 w-2 rounded-full bg-rose-400" /> 难点
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyHighlight('blue', false, true);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-white/15"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-sky-300" /> 批注
            </button>
            <div className="mx-0.5 h-3.5 w-px bg-white/20" />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyHighlight('blue', true, false);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-500"
            >
              <Sparkles className="h-3.5 w-3.5" /> 问 AI
            </button>
          </div>
        )}

        <div
          className={`w-full max-w-[740px] space-y-5 transition-[margin] duration-200 ${
            aiDrawerOpen ? 'mx-auto lg:ml-3 lg:mr-auto' : 'mx-auto'
          }`}
        >
          {/* Minimalist Top Bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={sidebarOpen ? '收起目录' : '展开目录'}
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>

              <div className="hidden items-center gap-0.5 rounded-lg bg-zinc-100 p-0.5 text-[11px] dark:bg-zinc-900 sm:flex">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => updateSettings({ fontSize: sz })}
                    className={`rounded-md px-2 py-0.5 font-medium ${
                      workspace.settings.fontSize === sz
                        ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : 'A+'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="mr-1 font-mono text-[11px] text-zinc-400">
                {currentIdx >= 0 ? `${currentIdx + 1}/${filteredQuestions.length}` : ''}
              </span>
              <button
                type="button"
                onClick={goPrev}
                disabled={currentIdx <= 0}
                className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-700 hover:border-zinc-300 disabled:opacity-35 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> 上一题
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={currentIdx < 0 || currentIdx >= filteredQuestions.length - 1}
                className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-700 hover:border-zinc-300 disabled:opacity-35 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                下一题 <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {activeQuestion && (
            <>
              <article className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)] dark:border-zinc-800/90 dark:bg-zinc-900/90 sm:p-8">
                {/* Metadata Line */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-zinc-500 dark:text-zinc-400">
                      {activeQuestion.qid}
                    </span>
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      {activeQuestion.module}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {activeQuestion.kind === 'mcq'
                        ? activeQuestion.multi
                          ? '多选题'
                          : '单选题'
                        : '问答题'}
                    </span>
                    <span className="text-amber-500">{'★'.repeat(activeQuestion.stars)}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="收藏本题"
                      onClick={() => toggleStar(activeQuestion.uid)}
                      className={`rounded-lg p-1.5 transition ${
                        currentProgress?.starred
                          ? 'bg-amber-50 text-amber-500 dark:bg-amber-950/40'
                          : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${currentProgress?.starred ? 'fill-amber-400' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askAi(activeQuestion.uid, '用最通俗的例子再讲透这题，并给 2 个常见追问。', undefined, true)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-zinc-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Sparkles className="h-3 w-3" /> 问 AI
                    </button>
                  </div>
                </div>

                {/* Title */}
                <h1
                  onMouseUp={() => handleTextMouseUp('title')}
                  className="mt-4 text-xl font-bold leading-snug tracking-tight text-zinc-900 dark:text-white"
                >
                  <RichText
                    content={activeQuestion.title}
                    highlights={titleHighlights}
                    onClickHighlight={(hl) => {
                      setEditingHl(hl);
                      setHlNoteDraft(hl.note || '');
                    }}
                  />
                </h1>

                {/* Interactive MCQ Options (if MCQ) */}
                {activeQuestion.kind === 'mcq' && activeQuestion.options.length > 0 && (
                  <div className="mt-5 space-y-2">
                    {activeQuestion.options.map((opt) => {
                      const picked = pickedKeys.includes(opt.key);
                      const isCorrect = correctSet.has(opt.key);
                      let cls =
                        'border-zinc-200/90 bg-zinc-50/50 text-zinc-800 hover:border-blue-400 hover:bg-blue-50/40 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-200';
                      if (checkedMcq) {
                        if (isCorrect) {
                          cls =
                            'border-emerald-500/70 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-950/35 dark:text-emerald-100';
                        } else if (picked && !isCorrect) {
                          cls =
                            'border-rose-400 bg-rose-50/80 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200';
                        }
                      } else if (picked) {
                        cls =
                          'border-blue-500 bg-blue-50/70 text-blue-950 ring-1 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-100';
                      }

                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handlePickStudyOption(opt.key)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${cls}`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white font-mono text-xs font-bold text-zinc-700 shadow-2xs ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700">
                              {opt.key}
                            </span>
                            <span className="leading-relaxed">
                              <RichText content={opt.text} />
                            </span>
                          </div>
                          {checkedMcq && isCorrect && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          )}
                          {checkedMcq && picked && !isCorrect && (
                            <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                          )}
                        </button>
                      );
                    })}

                    <div className="flex items-center justify-between pt-1 text-xs">
                      {!checkedMcq ? (
                        <div className="flex items-center gap-2">
                          {activeQuestion.multi && (
                            <button
                              type="button"
                              disabled={pickedKeys.length === 0}
                              onClick={() => setCheckedMcq(true)}
                              className="rounded-lg bg-zinc-900 px-3 py-1 font-medium text-white disabled:opacity-35 dark:bg-blue-600"
                            >
                              核对多选
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setCheckedMcq(true)}
                            className="inline-flex items-center gap-1 text-zinc-400 hover:text-blue-600"
                          >
                            <Eye className="h-3.5 w-3.5" /> 直接看答案
                          </button>
                        </div>
                      ) : (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          正确答案：{activeQuestion.answer}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* QA Short Answer pill if present */}
                {activeQuestion.kind === 'qa' && activeQuestion.answer && (
                  <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                    参考答案：{activeQuestion.answer}
                  </div>
                )}

                {/* Editorial Block 1: Plain Explanation */}
                <div
                  onMouseUp={() => handleTextMouseUp('plain')}
                  className="mt-6 border-l-[3px] border-zinc-300 pl-4 dark:border-zinc-700"
                >
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    大白话秒懂
                  </div>
                  <RichText
                    content={activeQuestion.plain}
                    highlights={plainHighlights}
                    onClickHighlight={(hl) => {
                      setEditingHl(hl);
                      setHlNoteDraft(hl.note || '');
                    }}
                    className={`text-zinc-700 dark:text-zinc-300 ${fontClass}`}
                  />
                </div>

                {/* Editorial Block 2: Oral Answer / Summary */}
                <div
                  onMouseUp={() => handleTextMouseUp('oral')}
                  className="mt-6 rounded-xl border-l-[3px] border-blue-600 bg-blue-50/40 py-3.5 pl-4 pr-4 dark:bg-blue-950/20"
                >
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    {activeQuestion.kind === 'mcq' ? '考点总结' : '面试标准口播'}
                  </div>
                  <RichText
                    content={activeQuestion.oral}
                    highlights={oralHighlights}
                    onClickHighlight={(hl) => {
                      setEditingHl(hl);
                      setHlNoteDraft(hl.note || '');
                    }}
                    className={`text-zinc-800 dark:text-zinc-200 ${fontClass}`}
                  />
                </div>

                {/* Bottom Mastery Actions */}
                <div className="mt-7 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() =>
                      toggleWrongBook(activeQuestion.uid, !currentProgress?.inWrongBook)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      currentProgress?.inWrongBook
                        ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-800'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {currentProgress?.inWrongBook ? '已在错题本' : '加入错题'}
                  </button>

                  <button
                    type="button"
                    onClick={() => rateQuestion(activeQuestion.uid, 'fuzzy')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      currentProgress?.lastResult === 'fuzzy'
                        ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-amber-600 dark:hover:bg-zinc-800'
                    }`}
                  >
                    稍后复习
                  </button>

                  <button
                    type="button"
                    onClick={() => rateQuestion(activeQuestion.uid, 'good')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                      currentProgress?.status === 'mastered'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {currentProgress?.status === 'mastered' ? '已掌握' : '标记掌握'}
                  </button>
                </div>
              </article>

              {/* Inline Clicked Highlight Editor */}
              {editingHl && (
                <div className="rounded-2xl border border-amber-300/80 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <span className="truncate">“{editingHl.text}”</span>
                    <button type="button" onClick={() => setEditingHl(null)}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={hlNoteDraft}
                    onChange={(e) => setHlNoteDraft(e.target.value)}
                    placeholder="添加批注..."
                    className="mt-2 w-full rounded-xl border border-amber-200 bg-white p-2.5 text-xs outline-none focus:border-amber-500 dark:border-amber-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <div className="mt-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        removeHighlight(activeQuestion.uid, editingHl.id);
                        setEditingHl(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 删除
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          askAi(
                            activeQuestion.uid,
                            hlNoteDraft.trim() || '请重点解释这个片段。',
                            editingHl.text,
                            true
                          )
                        }
                        className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-500"
                      >
                        问 AI
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateHighlightNote(activeQuestion.uid, editingHl.id, hlNoteDraft);
                          setEditingHl(null);
                        }}
                        className="rounded-lg bg-zinc-900 px-3 py-1 text-xs font-medium text-white dark:bg-amber-600"
                      >
                        保存
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Highlights + Note */}
              <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/90 dark:bg-zinc-900/90">
                {currentAnnotation && currentAnnotation.highlights.length > 0 && (
                  <div className="mb-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
                      <Bookmark className="h-3.5 w-3.5 text-amber-500" /> 标注（
                      {currentAnnotation.highlights.length}）
                    </div>
                    {currentAnnotation.highlights.map((hl) => (
                      <div
                        key={hl.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-800/60"
                      >
                        <div className="min-w-0 flex-1">
                          <span
                            className={`mr-2 inline-block h-2 w-2 rounded-full ${
                              hl.color === 'rose'
                                ? 'bg-rose-500'
                                : hl.color === 'blue'
                                ? 'bg-blue-500'
                                : 'bg-yellow-400'
                            }`}
                          />
                          <span className="text-zinc-800 dark:text-zinc-200">“{hl.text}”</span>
                          {hl.note && <span className="ml-2 text-zinc-400">— {hl.note}</span>}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              askAi(activeQuestion.uid, hl.note || '请解释这个标注。', hl.text, true)
                            }
                            className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                          >
                            问 AI
                          </button>
                          <button
                            type="button"
                            onClick={() => removeHighlight(activeQuestion.uid, hl.id)}
                            className="text-zinc-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
                    <StickyNote className="h-3.5 w-3.5" /> 笔记
                  </span>
                  {noteSavedFlag && (
                    <span className="text-[11px] font-medium text-emerald-600">已保存</span>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onBlur={handleSaveNote}
                  placeholder="写点笔记..."
                  className="mt-2 w-full resize-none rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs leading-relaxed text-zinc-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-100"
                />
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
