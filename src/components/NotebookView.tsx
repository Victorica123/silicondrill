import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Highlighter,
  Play,
  Printer,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatPlainPreview, RichText } from '../utils/markdown';

export const NotebookView: React.FC = () => {
  const {
    dataset,
    questionMap,
    workspace,
    launchDrill,
    openInStudy,
    toggleWrongBook,
    removeHighlight,
    askAi,
  } = useApp();

  const [subTab, setSubTab] = useState<'wrong' | 'highlights' | 'pdf'>('wrong');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [pdfScope, setPdfScope] = useState<'group' | 'module' | 'wrong_and_hl' | 'star3'>('group');
  const [pdfGroup, setPdfGroup] = useState(dataset.groups[0]?.id || 'foundation');
  const [pdfModule, setPdfModule] = useState(dataset.modules[0] || '');

  const wrongQuestions = useMemo(() => {
    return dataset.questions
      .filter((q) => {
        if (!workspace.progress[q.uid]?.inWrongBook) return false;
        if (moduleFilter !== 'all' && q.module !== moduleFilter) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (workspace.progress[b.uid]?.wrongCount || 0) -
          (workspace.progress[a.uid]?.wrongCount || 0)
      );
  }, [dataset.questions, moduleFilter, workspace.progress]);

  const annotatedEntries = useMemo(() => {
    return Object.entries(workspace.annotations)
      .map(([uid, ann]) => ({ uid, ann, q: questionMap.get(uid) }))
      .filter(
        (x) =>
          x.q &&
          (x.ann.highlights.length > 0 || x.ann.personalNote.trim().length > 0) &&
          (moduleFilter === 'all' || x.q.module === moduleFilter)
      )
      .sort((a, b) => b.ann.updatedAt.localeCompare(a.ann.updatedAt));
  }, [moduleFilter, questionMap, workspace.annotations]);

  const pdfQuestions = useMemo(() => {
    if (pdfScope === 'group') {
      const modSet = new Set(dataset.groups.find((g) => g.id === pdfGroup)?.modules || []);
      return dataset.questions.filter((q) => modSet.has(q.module));
    }
    if (pdfScope === 'wrong_and_hl') {
      return dataset.questions.filter((q) => {
        const p = workspace.progress[q.uid];
        const a = workspace.annotations[q.uid];
        return Boolean(
          p?.inWrongBook || p?.starred || (a && (a.highlights.length > 0 || a.personalNote.trim()))
        );
      });
    }
    if (pdfScope === 'star3') {
      return dataset.questions.filter((q) => q.stars === 3);
    }
    return dataset.questions.filter((q) => q.module === pdfModule);
  }, [dataset.groups, dataset.questions, pdfGroup, pdfModule, pdfScope, workspace.annotations, workspace.progress]);

  return (
    <div className="mx-auto max-w-[1140px] px-4 pb-24 pt-6 sm:px-6">
      {/* Header Tabs */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setSubTab('wrong')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === 'wrong'
                ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
            错题 ({wrongQuestions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('highlights')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === 'highlights'
                ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            <Highlighter className="h-3.5 w-3.5 text-amber-500" />
            标注 ({annotatedEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pdf')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === 'pdf'
                ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            <Printer className="h-3.5 w-3.5 text-blue-600" />
            PDF 导出
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'wrong' && wrongQuestions.length > 0 && (
            <button
              type="button"
              onClick={() =>
                launchDrill({
                  mode: 'custom',
                  uidList: wrongQuestions.map((q) => q.uid),
                  count: wrongQuestions.length,
                  shuffle: false,
                  label: '错题消灭',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <Play className="h-3.5 w-3.5" /> 刷全部错题
            </button>
          )}
          {subTab !== 'pdf' && (
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <option value="all">全部板块</option>
              {dataset.modules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* WRONG BOOK */}
      {subTab === 'wrong' && (
        <div className="space-y-3">
          {wrongQuestions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <div className="mt-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                暂无错题
              </div>
            </div>
          ) : (
            wrongQuestions.map((q) => {
              const p = workspace.progress[q.uid];
              return (
                <div
                  key={q.uid}
                  className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-zinc-400">{q.qid}</span>
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                          {q.module}
                        </span>
                        <span className="text-[11px] font-semibold text-rose-500">
                          错 {p?.wrongCount || 1} 次
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-zinc-900 dark:text-white">
                        {formatPlainPreview(q.title)}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openInStudy(q.uid)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> 精读
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleWrongBook(q.uid, false)}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        移出
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 border-l-2 border-zinc-200 pl-3 text-xs leading-relaxed text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                    <RichText content={q.plain} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* HIGHLIGHTS */}
      {subTab === 'highlights' && (
        <div className="space-y-3">
          {annotatedEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-white py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <Highlighter className="h-8 w-8 text-amber-400" />
              <div className="mt-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                暂无划词标注或笔记
              </div>
            </div>
          ) : (
            annotatedEntries.map(({ uid, ann, q }) => {
              if (!q) return null;
              return (
                <div
                  key={uid}
                  className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-zinc-400">{q.qid}</span>
                      <h3 className="mt-0.5 text-sm font-bold text-zinc-900 dark:text-white">
                        {formatPlainPreview(q.title)}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => openInStudy(uid)}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-500 hover:text-blue-600"
                    >
                      原题 <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {ann.highlights.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {ann.highlights.map((hl) => (
                        <div
                          key={hl.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-800/60"
                        >
                          <div className="min-w-0">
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
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                openInStudy(uid);
                                askAi(uid, hl.note || '请解释这个片段。', hl.text, true);
                              }}
                              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:underline"
                            >
                              <Sparkles className="h-3 w-3" /> 问 AI
                            </button>
                            <button
                              type="button"
                              onClick={() => removeHighlight(uid, hl.id)}
                              className="text-zinc-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {ann.personalNote.trim() && (
                    <div className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-amber-50/60 px-3 py-2 text-xs text-zinc-700 dark:bg-amber-950/20 dark:text-zinc-300">
                      <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="whitespace-pre-wrap">{ann.personalNote}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* PDF EXPORT */}
      {subTab === 'pdf' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'group', label: '按知识阶段' },
                { id: 'module', label: '按单个板块' },
                { id: 'wrong_and_hl', label: '错题与标注' },
                { id: 'star3', label: '全部高频必背' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPdfScope(opt.id as typeof pdfScope)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    pdfScope === opt.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              {pdfScope === 'group' && (
                <select
                  value={pdfGroup}
                  onChange={(e) => setPdfGroup(e.target.value)}
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {dataset.groups.map((g, i) => (
                    <option key={g.id} value={g.id}>
                      0{i + 1}. {g.label}
                    </option>
                  ))}
                </select>
              )}

              {pdfScope === 'module' && (
                <select
                  value={pdfModule}
                  onChange={(e) => setPdfModule(e.target.value)}
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {dataset.modules.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={pdfQuestions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Printer className="h-3.5 w-3.5" /> 打印 / 存为 PDF ({pdfQuestions.length})
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 sm:p-8">
            <div className="mb-5 border-b-2 border-zinc-900 pb-2.5">
              <h1 className="text-xl font-bold text-zinc-900">
                数字 IC 全流程笔面试手册（{pdfQuestions.length} 题）
              </h1>
            </div>

            <div className="space-y-4">
              {pdfQuestions.map((q, i) => {
                const ann = workspace.annotations[q.uid];
                return (
                  <article key={q.uid} className="print-card rounded-xl border border-zinc-200 p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="text-sm font-bold text-zinc-900">
                        {i + 1}. [{q.qid}] {formatPlainPreview(q.title)}
                      </h2>
                      <span className="shrink-0 text-[11px] text-zinc-500">{q.module}</span>
                    </div>
                    {q.kind === 'mcq' && q.options.length > 0 && (
                      <div className="mt-2 grid grid-cols-1 gap-1 pl-2 text-xs text-zinc-700 sm:grid-cols-2">
                        {q.options.map((o) => (
                          <div key={o.key}>
                            <strong>{o.key}.</strong> {formatPlainPreview(o.text)}
                          </div>
                        ))}
                      </div>
                    )}
                    {q.answer && (
                      <div className="mt-1.5 text-xs font-semibold text-emerald-700">
                        答案：{q.answer}
                      </div>
                    )}
                    <div className="mt-2 border-l-2 border-zinc-300 pl-3 text-xs leading-relaxed text-zinc-700">
                      <RichText content={q.plain} />
                    </div>
                    <div className="mt-2 rounded-lg bg-zinc-50 p-2.5 text-xs leading-relaxed text-zinc-800">
                      <strong>{q.kind === 'mcq' ? '考点：' : '口播：'}</strong>
                      <RichText content={q.oral} className="mt-0.5" />
                    </div>
                    {ann?.personalNote?.trim() && (
                      <div className="mt-2 text-xs text-amber-800">
                        <strong>笔记：</strong> {ann.personalNote}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
