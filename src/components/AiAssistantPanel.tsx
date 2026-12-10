import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Maximize2,
  Minimize2,
  Quote,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatMessage, Question } from '../types';
import { streamAiReply } from '../utils/aiClient';
import { RichText } from '../utils/markdown';

interface AiAssistantPanelProps {
  activeQuestion: Question | null;
}

const QUICK_CHIPS = [
  { label: '大白话举例', prompt: '用生活类比把这题再讲通俗一点' },
  { label: '连环追问', prompt: '面试官沿着这题最常追问哪 2 个问题？给出简短答法' },
  { label: '画示意图', prompt: '画一个简明 ASCII 示意图帮助记忆' },
  { label: '出变式题', prompt: '基于这题出 1 道面试变式题（先别给答案）' },
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({ activeQuestion }) => {
  const {
    workspace,
    aiDrawerOpen,
    setAiDrawerOpen,
    pendingAiAsk,
    clearPendingAiAsk,
    appendChatMessages,
    clearQuestionChat,
    setSettingsModalOpen,
  } = useApp();

  const [input, setInput] = useState('');
  const [quoted, setQuoted] = useState<string>('');
  const [streamingText, setStreamingText] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tall, setTall] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const qUid = activeQuestion?.uid || '__global__';
  const history = workspace.aiChats[qUid] || [];
  const isConfigured = Boolean(workspace.aiConfig.baseUrl.trim() && workspace.aiConfig.model.trim());
  const hasKey = Boolean(
    workspace.aiConfig.apiKey.trim() || workspace.aiConfig.providerPreset === 'ollama'
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history.length, streamingText, qUid, aiDrawerOpen]);

  const sendMessage = async (textOverride?: string, quoteOverride?: string) => {
    const userText = (textOverride ?? input).trim();
    const usedQuote = quoteOverride !== undefined ? quoteOverride : quoted;
    if (!userText || isStreaming) return;

    setErrorMsg('');
    if (!isConfigured || !hasKey) {
      setErrorMsg('请先点击右上角齿轮填入自己的模型 API。');
      return;
    }

    const userMsg: ChatMessage = {
      id: `m_${Date.now()}_u`,
      role: 'user',
      content: userText,
      quotedText: usedQuote || undefined,
      ts: Date.now(),
    };

    const currentHistory = workspace.aiChats[qUid] || [];
    appendChatMessages(qUid, [userMsg]);
    setInput('');
    setQuoted('');
    setIsStreaming(true);
    setStreamingText('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const fullReply = await streamAiReply({
        config: workspace.aiConfig,
        question: activeQuestion,
        history: currentHistory,
        userText,
        quotedText: usedQuote || undefined,
        signal: controller.signal,
        onToken: (chunk) => setStreamingText(chunk),
      });
      appendChatMessages(qUid, [
        {
          id: `m_${Date.now()}_a`,
          role: 'assistant',
          content: fullReply,
          ts: Date.now(),
        },
      ]);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (streamingText.trim()) {
          appendChatMessages(qUid, [
            {
              id: `m_${Date.now()}_a`,
              role: 'assistant',
              content: `${streamingText}\n\n（已停止）`,
              ts: Date.now(),
            },
          ]);
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setIsStreaming(false);
      setStreamingText('');
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!pendingAiAsk) return;
    if (activeQuestion && pendingAiAsk.questionUid !== activeQuestion.uid) return;
    const { prompt, quotedText, autoSend } = pendingAiAsk;
    clearPendingAiAsk();
    if (quotedText) setQuoted(quotedText);
    if (autoSend) {
      void sendMessage(prompt, quotedText || '');
    } else {
      setInput(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAiAsk, activeQuestion?.uid]);

  // Collapsed Floating Pill (bottom-right)
  if (!aiDrawerOpen) {
    return (
      <button
        type="button"
        onClick={() => setAiDrawerOpen(true)}
        aria-label="打开 AI 助教聊天框"
        className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-zinc-200/90 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:scale-[1.02] hover:bg-zinc-800 dark:border-zinc-700 dark:bg-blue-600 dark:hover:bg-blue-500"
      >
        <Sparkles className="h-3.5 w-3.5 text-sky-300 dark:text-white" />
        <span>AI 助教</span>
        <span
          className={`h-1.5 w-1.5 rounded-full ${hasKey ? 'bg-emerald-400' : 'bg-amber-400'}`}
        />
      </button>
    );
  }

  // Expanded Floating Chatbox (nested cleanly in bottom-right upper layer, compact 360px width)
  return (
    <section
      aria-label="AI 助教聊天框"
      className={`no-print fixed bottom-4 right-4 z-40 flex w-[calc(100vw-2rem)] max-w-[360px] flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/95 shadow-[0_16px_48px_rgba(15,23,42,0.14)] backdrop-blur-xl transition-all duration-200 dark:border-zinc-800 dark:bg-zinc-900/95 dark:shadow-[0_16px_48px_rgba(0,0,0,0.55)] ${
        tall ? 'h-[calc(100vh-84px)]' : 'h-[500px] max-h-[calc(100vh-88px)]'
      }`}
    >
      {/* Slim Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2.5 dark:border-zinc-800">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-sky-300 dark:bg-blue-600 dark:text-white">
            <Bot className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">AI 助教</span>
          {activeQuestion && (
            <span className="truncate rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              {activeQuestion.qid}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          {history.length > 0 && (
            <button
              type="button"
              aria-label="清空对话"
              onClick={() => clearQuestionChat(qUid)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-rose-500 dark:hover:bg-zinc-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="配置 API"
            onClick={() => setSettingsModalOpen(true)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-blue-600 dark:hover:bg-zinc-800"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={tall ? '缩小窗口' : '增高窗口'}
            onClick={() => setTall(!tall)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            {tall ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            aria-label="收起聊天框"
            onClick={() => setAiDrawerOpen(false)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Chat Stream */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        {history.length === 0 && !isStreaming && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {QUICK_CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => void sendMessage(c.prompt)}
                className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11.5px] font-medium text-zinc-600 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {history.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[92%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-zinc-900 text-white dark:bg-blue-600'
                  : 'bg-zinc-100/90 text-zinc-800 dark:bg-zinc-800/90 dark:text-zinc-200'
              }`}
            >
              {m.quotedText && (
                <div className="mb-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px] opacity-90">
                  “{m.quotedText}”
                </div>
              )}
              {m.role === 'user' ? (
                <div className="whitespace-pre-wrap">{m.content}</div>
              ) : (
                <RichText content={m.content} className="text-xs leading-relaxed" />
              )}
            </div>
          </div>
        ))}

        {isStreaming && (
          <div className="flex flex-col items-start">
            <div className="max-w-[92%] rounded-2xl bg-zinc-100/90 px-3 py-2 text-xs leading-relaxed text-zinc-800 dark:bg-zinc-800/90 dark:text-zinc-200">
              {streamingText ? (
                <RichText content={streamingText} className="text-xs leading-relaxed" />
              ) : (
                <span className="animate-pulse text-zinc-400">思考中...</span>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Footer Input */}
      <div className="border-t border-zinc-100 p-2.5 dark:border-zinc-800">
        {!hasKey && (
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="mb-2 flex w-full items-center justify-between rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300"
          >
            <span>未填写模型 API Key（仅存本地）</span>
            <span className="font-semibold">去配置 →</span>
          </button>
        )}

        {quoted && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] text-blue-700 dark:bg-blue-950/50 dark:text-blue-200">
            <span className="flex min-w-0 items-center gap-1 truncate">
              <Quote className="h-3 w-3 shrink-0" />
              <span className="truncate">“{quoted}”</span>
            </span>
            <button type="button" onClick={() => setQuoted('')} className="shrink-0">
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={isConfigured ? `向 ${workspace.aiConfig.model} 提问...` : '输入问题...'}
            className="max-h-24 min-h-[36px] flex-1 resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
          />
          {isStreaming ? (
            <button
              type="button"
              aria-label="停止"
              onClick={() => abortRef.current?.abort()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white hover:bg-rose-700"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              aria-label="发送"
              onClick={() => void sendMessage()}
              disabled={!input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition hover:bg-zinc-800 disabled:opacity-35 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
