import type { AiConfig, ChatMessage, Question } from '../types';

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  placeholderKey: string;
  note: string;
}

export const AI_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    placeholderKey: 'sk-...',
    note: '性价比极高，支持浏览器直连 CORS',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    placeholderKey: 'sk-...',
    note: '国内直连速度快，支持 Qwen / DeepSeek 等多模型',
  },
  {
    id: 'dashscope',
    name: '阿里通义千问 DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    placeholderKey: 'sk-...',
    note: '阿里云百炼 OpenAI 兼容接口',
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    placeholderKey: 'xxxx.xxxx',
    note: 'glm-4-flash 免费/极低成本，适合高频刷题问答',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    placeholderKey: 'sk-or-v1-...',
    note: '支持 Claude / Gemini / GPT 全系列，天然支持 CORS',
  },
  {
    id: 'openai',
    name: 'OpenAI 官方',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    placeholderKey: 'sk-...',
    note: '需具备访问 OpenAI 的网络环境',
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:14b',
    placeholderKey: 'ollama（可随意填）',
    note: '零费用纯本地模型（需配置 OLLAMA_ORIGINS=*）',
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    defaultModel: '',
    placeholderKey: '你的 API Key',
    note: '支持任意提供 /chat/completions 的中转站或企业网关',
  },
];

function buildEndpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

export function buildSystemPrompt(question: Question | null): string {
  const base = `你是一位资深数字 IC 全流程（数模电、体系结构、Verilog/SV 前端、验证/DFT、逻辑综合、STA、数字后端 APR 与签核）笔面试导师，擅长用极通俗的大白话、生活类比和清晰物理因果帮学生彻底搞懂原理。
回答要求：
1. 先给 1~2 句直击本质的大白话结论，再展开关键物理原理、语法细节或 EDA 命令。
2. 如涉及时序路径、状态机、时钟树或电路结构，尽量用简短清晰的 ASCII 示意图或公式帮助理解。
3. 末尾顺带提醒 1 句“笔试/面试最容易踩的坑或连环追问点”。
4. 排版简洁，避免空话套话。`;

  if (!question) return base;
  const optBlock =
    question.kind === 'mcq' && question.options.length > 0
      ? `\n- 选项：\n${question.options.map((o) => `  ${o.key}. ${o.text}`).join('\n')}\n- 正确答案：${question.answer}`
      : question.answer
      ? `\n- 参考答案：${question.answer}`
      : '';

  return `${base}

【当前学生正在学习的题目上下文】
- 编号：${question.qid}（板块：${question.module}）
- 题干：${question.title}${optBlock}
- 大白话解析：${question.plain}
- 考点与口播：${question.oral}`;
}

export async function testAiConnection(
  config: AiConfig
): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  if (!config.baseUrl.trim() || !config.model.trim()) {
    return { ok: false, error: '请先填写 Base URL 和模型名称' };
  }
  try {
    const res = await fetch(buildEndpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey.trim() ? { Authorization: `Bearer ${config.apiKey.trim()}` } : {}),
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages: [{ role: 'user', content: '用一句话回复：连接成功' }],
        max_tokens: 32,
        temperature: 0.2,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return {
        ok: false,
        error: `HTTP ${res.status}：${txt.slice(0, 180) || res.statusText}`,
      };
    }
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content || '连接成功';
    return { ok: true, reply: String(reply).trim() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `网络或跨域（CORS）请求失败：${msg}。提示：请确认 Base URL 正确且该厂商接口允许浏览器直连。`,
    };
  }
}

export async function streamAiReply(params: {
  config: AiConfig;
  question: Question | null;
  history: ChatMessage[];
  userText: string;
  quotedText?: string;
  signal: AbortSignal;
  onToken: (fullText: string) => void;
}): Promise<string> {
  const { config, question, history, userText, quotedText, signal, onToken } = params;
  if (!config.baseUrl.trim() || !config.model.trim()) {
    throw new Error('尚未配置 AI 模型 API，请先点击右上角“配置 API”填入你的 Base URL、API Key 与模型名。');
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: buildSystemPrompt(question) },
  ];

  // Keep last 8 turns for focused context
  for (const m of history.slice(-8)) {
    const content = m.quotedText
      ? `【我划选的困惑片段】：“${m.quotedText}”\n\n${m.content}`
      : m.content;
    messages.push({ role: m.role, content });
  }

  const finalUserMsg = quotedText
    ? `【我划选的困惑片段】：“${quotedText}”\n\n${userText}`
    : userText;
  messages.push({ role: 'user', content: finalUserMsg });

  const res = await fetch(buildEndpoint(config.baseUrl), {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey.trim() ? { Authorization: `Bearer ${config.apiKey.trim()}` } : {}),
    },
    body: JSON.stringify({
      model: config.model.trim(),
      messages,
      temperature: config.temperature ?? 0.4,
      stream: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`接口返回 HTTP ${res.status}：${errText.slice(0, 220) || res.statusText}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.body || contentType.includes('application/json')) {
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content || '';
    onToken(content);
    return content;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content ?? '';
        if (delta) {
          accumulated += delta;
          onToken(accumulated);
        }
      } catch {
        // Ignore partial SSE chunk
      }
    }
  }

  return accumulated || '（模型返回为空，请检查模型名称或 API 额度）';
}
