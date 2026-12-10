import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Flame,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calcStreak, todayStr } from '../utils/storage';

export const DashboardView: React.FC = () => {
  const {
    dataset,
    questionMap,
    currentUser,
    workspace,
    launchDrill,
    openInStudy,
    selectedUid,
  } = useApp();

  const today = todayStr(0);
  const [selectedDay, setSelectedDay] = useState<string>(today);

  const stats = useMemo(() => {
    let mastered = 0;
    let wrongCount = 0;
    let dueCount = 0;
    for (const [, p] of Object.entries(workspace.progress)) {
      if (p.status === 'mastered') mastered++;
      if (p.inWrongBook) wrongCount++;
      if (p.nextReviewDate <= today && p.status !== 'new') dueCount++;
    }
    const todayLog = workspace.dailyLogs[today];
    const todayDone = todayLog ? Math.max(todayLog.practicedCount, todayLog.studiedIds.length) : 0;
    const streak = calcStreak(workspace.dailyLogs);
    const highFreqTotal = dataset.questions.filter((q) => q.stars === 3).length;
    const highFreqMastered = dataset.questions.filter(
      (q) => q.stars === 3 && workspace.progress[q.uid]?.status === 'mastered'
    ).length;

    return { mastered, wrongCount, dueCount, todayDone, streak, highFreqTotal, highFreqMastered };
  }, [dataset.questions, today, workspace.dailyLogs, workspace.progress]);

  const heatmapDays = useMemo(() => {
    const days: Array<{ date: string; count: number; wrongs: number }> = [];
    for (let i = 111; i >= 0; i--) {
      const date = todayStr(-i);
      const log = workspace.dailyLogs[date];
      const count = log ? Math.max(log.practicedCount, log.studiedIds.length) : 0;
      const wrongs = log ? log.wrongIds.length : 0;
      days.push({ date, count, wrongs });
    }
    return days;
  }, [workspace.dailyLogs]);

  // Grouped 4-Stage / 12-Module end-to-end IC knowledge tree
  const groupedModules = useMemo(() => {
    return dataset.groups.map((g, gIdx) => {
      const mods = g.modules.map((mod) => {
        const qs = dataset.questions.filter((q) => q.module === mod);
        const mcqCount = qs.filter((q) => q.kind === 'mcq').length;
        const qaCount = qs.length - mcqCount;
        const mastered = qs.filter((q) => workspace.progress[q.uid]?.status === 'mastered').length;
        const wrong = qs.filter((q) => workspace.progress[q.uid]?.inWrongBook).length;
        const pct = qs.length ? Math.round((mastered / qs.length) * 100) : 0;
        return {
          name: mod,
          total: qs.length,
          mcqCount,
          qaCount,
          mastered,
          wrong,
          pct,
          firstUid: qs[0]?.uid,
        };
      });
      const groupTotal = mods.reduce((s, x) => s + x.total, 0);
      const groupMastered = mods.reduce((s, x) => s + x.mastered, 0);
      return {
        ...g,
        stepNum: `0${gIdx + 1}`,
        total: groupTotal,
        mastered: groupMastered,
        items: mods,
      };
    });
  }, [dataset.groups, dataset.questions, workspace.progress]);

  const dailyGoal = workspace.settings.dailyGoal || 20;
  const goalPct = Math.min(100, Math.round((stats.todayDone / dailyGoal) * 100));
  const selectedDayLog = workspace.dailyLogs[selectedDay];

  const heatColor = (count: number) => {
    if (count <= 0) return 'bg-zinc-200/75 dark:bg-zinc-800';
    if (count < 5) return 'bg-emerald-200 dark:bg-emerald-900/80';
    if (count < 15) return 'bg-emerald-400 dark:bg-emerald-700';
    if (count < 30) return 'bg-emerald-500 dark:bg-emerald-500';
    return 'bg-emerald-600 dark:bg-emerald-400';
  };

  return (
    <div className="mx-auto max-w-[1260px] space-y-6 px-4 pb-24 pt-7 sm:px-6">
      {/* Top Row: Compact Header + Metric Strip */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
              {currentUser?.displayName || '同学'}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-600 dark:bg-orange-950/50 dark:text-orange-300">
              <Flame className="h-3.5 w-3.5" /> {stats.streak} 天
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <div className="h-1.5 w-44 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-500"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <span className="text-xs font-medium text-zinc-500">
              今日 {stats.todayDone} / {dailyGoal}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span className="text-xs text-zinc-500">掌握</span>
            <strong className="text-sm font-bold text-zinc-900 dark:text-white">
              {stats.mastered}/{dataset.total}
            </strong>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <AlertTriangle className="h-4 w-4 text-rose-500" />
            <span className="text-xs text-zinc-500">错题</span>
            <strong className="text-sm font-bold text-rose-600 dark:text-rose-400">
              {stats.wrongCount}
            </strong>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <RefreshCw className="h-4 w-4 text-amber-500" />
            <span className="text-xs text-zinc-500">待复习</span>
            <strong className="text-sm font-bold text-amber-600 dark:text-amber-400">
              {stats.dueCount}
            </strong>
          </div>
        </div>
      </div>

      {/* 3 Quick Actions */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        <button
          type="button"
          onClick={() =>
            launchDrill({
              mode: 'high_freq',
              count: 20,
              shuffle: true,
              label: '高频必背冲刺',
            })
          }
          className="group flex items-center justify-between rounded-2xl bg-zinc-900 px-5 py-4 text-left text-white transition hover:bg-zinc-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <Zap className="h-4 w-4 text-sky-400 dark:text-white" /> 高频必背冲刺
            </div>
            <div className="mt-1 text-xs text-zinc-400 dark:text-blue-100">
              20 题 · 已掌握 {stats.highFreqMastered}/{stats.highFreqTotal}
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-1 group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() =>
            launchDrill({
              mode: stats.wrongCount > 0 ? 'wrong_book' : 'mock_exam',
              count: stats.wrongCount > 0 ? 20 : 15,
              shuffle: stats.wrongCount === 0,
              label: stats.wrongCount > 0 ? '错题消灭' : '全流程模拟考',
            })
          }
          className="group flex items-center justify-between rounded-2xl border border-zinc-200/90 bg-white px-5 py-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
        >
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-white">
              <RefreshCw className="h-4 w-4 text-rose-500" />
              {stats.wrongCount > 0 ? `消灭错题 (${stats.wrongCount})` : '模拟考挑战'}
            </div>
            <div className="mt-1 text-xs text-zinc-400">
              {stats.wrongCount > 0 ? '答对自动移出错题本' : '选择 + 问答 · 15 题计时'}
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-1 group-hover:text-zinc-800 dark:group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() => openInStudy(selectedUid || dataset.questions[0].uid)}
          className="group flex items-center justify-between rounded-2xl border border-zinc-200/90 bg-white px-5 py-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
        >
          <div className="min-w-0 pr-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-white">
              <BookOpen className="h-4 w-4 text-blue-600" /> 继续学习
            </div>
            <div className="mt-1 truncate text-xs text-zinc-400">
              {questionMap.get(selectedUid)?.qid || 'M01-001'}{' '}
              {questionMap.get(selectedUid)?.title.replace(/`/g, '') || ''}
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition group-hover:translate-x-1 group-hover:text-zinc-800 dark:group-hover:text-white" />
        </button>
      </div>

      {/* Heatmap + Daily Log */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" /> 学习热力图
            </div>
            <div className="flex items-center gap-1 text-[10px] text-zinc-400">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-zinc-200 dark:bg-zinc-800" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-200 dark:bg-emerald-900" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-400 dark:bg-emerald-700" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-600 dark:bg-emerald-500" />
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="grid grid-flow-col grid-rows-7 gap-1.5" style={{ width: 'max-content' }}>
              {heatmapDays.map((d) => {
                const isSelected = d.date === selectedDay;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDay(d.date)}
                    title={`${d.date} · 刷题 ${d.count} · 错题 ${d.wrongs}`}
                    className={`relative h-3.5 w-3.5 rounded-[3px] transition hover:scale-110 ${heatColor(
                      d.count
                    )} ${isSelected ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-blue-400' : ''}`}
                  >
                    {d.wrongs > 0 && (
                      <span className="absolute right-0 top-0 h-1.5 w-1.5 rounded-full bg-rose-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-700 dark:text-zinc-200">
              {selectedDay === today ? '今日记录' : selectedDay}
            </span>
            {selectedDayLog && (
              <span className="text-zinc-400">
                {selectedDayLog.practicedCount} 次 · 错 {selectedDayLog.wrongIds.length}
              </span>
            )}
          </div>

          {!selectedDayLog ||
          (selectedDayLog.studiedIds.length === 0 && selectedDayLog.wrongIds.length === 0) ? (
            <div className="flex flex-1 items-center justify-center rounded-xl bg-zinc-50 py-6 text-xs text-zinc-400 dark:bg-zinc-800/40">
              暂无记录
            </div>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {selectedDayLog.wrongIds.map((uid) => {
                const q = questionMap.get(uid);
                if (!q) return null;
                return (
                  <button
                    key={`w-${uid}`}
                    type="button"
                    onClick={() => openInStudy(uid)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-left text-xs text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <span className="truncate">{q.qid} {q.title.replace(/`/g, '')}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 opacity-60" />
                  </button>
                );
              })}
              {selectedDayLog.studiedIds
                .filter((uid) => !selectedDayLog.wrongIds.includes(uid))
                .map((uid) => {
                  const q = questionMap.get(uid);
                  if (!q) return null;
                  return (
                    <button
                      key={`s-${uid}`}
                      type="button"
                      onClick={() => openInStudy(uid)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-800/60 dark:text-zinc-300"
                    >
                      <span className="truncate">{q.qid} {q.title.replace(/`/g, '')}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 opacity-40" />
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* 4-Stage / 12-Module Chronological Digital IC Flow Tree */}
      <div className="space-y-6">
        {groupedModules.map((g) => (
          <section key={g.id}>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
                  {g.stepNum}
                </span>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{g.label}</h2>
                <span className="text-xs text-zinc-400">
                  {g.mastered}/{g.total}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  launchDrill({
                    mode: 'custom',
                    groupId: g.id,
                    count: 20,
                    shuffle: true,
                    label: g.label,
                  })
                }
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                整段速刷 →
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((m) => (
                <div
                  key={m.name}
                  className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {m.name}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-zinc-400">
                      {m.mastered}/{m.total}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-400">
                    {m.mcqCount > 0 && <span>选择 {m.mcqCount}</span>}
                    {m.mcqCount > 0 && m.qaCount > 0 && <span>·</span>}
                    {m.qaCount > 0 && <span>问答 {m.qaCount}</span>}
                    {m.wrong > 0 && (
                      <>
                        <span>·</span>
                        <span className="font-medium text-rose-500">错 {m.wrong}</span>
                      </>
                    )}
                  </div>

                  <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${m.pct}%` }}
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        m.firstUid && openInStudy(m.firstUid, { module: m.name, groupId: g.id, kind: 'all' })
                      }
                      className="rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                    >
                      学习
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        launchDrill({
                          mode: 'custom',
                          module: m.name,
                          count: 20,
                          shuffle: true,
                          label: m.name,
                        })
                      }
                      className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                    >
                      刷题
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
