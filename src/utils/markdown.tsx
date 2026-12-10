import React from 'react';
import type { TextHighlight } from '../types';

function renderWithHighlights(
  text: string,
  highlights: TextHighlight[],
  onClickHighlight?: (hl: TextHighlight) => void,
  keyPrefix = 't'
): React.ReactNode {
  if (!highlights.length || !text) return text;
  // Find earliest matching highlight occurrence
  const valid = highlights
    .filter((h) => h.text && h.text.trim().length >= 2)
    .sort((a, b) => b.text.length - a.text.length);
  if (!valid.length) return text;

  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let guard = 0;

  while (remaining.length > 0 && guard < 40) {
    guard++;
    let bestIdx = -1;
    let bestHl: TextHighlight | null = null;
    for (const hl of valid) {
      const idx = remaining.indexOf(hl.text);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
        bestHl = hl;
      }
    }
    if (bestIdx === -1 || !bestHl) {
      nodes.push(remaining);
      break;
    }
    if (bestIdx > 0) {
      nodes.push(remaining.slice(0, bestIdx));
    }
    const matched = bestHl;
    const cls =
      matched.color === 'rose'
        ? 'hl-rose'
        : matched.color === 'blue'
        ? 'hl-blue'
        : 'hl-yellow';
    nodes.push(
      <mark
        key={`${keyPrefix}-hl-${guard}-${matched.id}`}
        className={cls}
        title={matched.note ? `批注：${matched.note}（点击查看/问AI）` : '已标注（点击管理或问AI）'}
        onClick={(e) => {
          e.stopPropagation();
          onClickHighlight?.(matched);
        }}
      >
        {matched.text}
      </mark>
    );
    remaining = remaining.slice(bestIdx + matched.text.length);
  }
  return nodes;
}

function formatLatexMath(expr: string): string {
  return expr
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\overline\{([^}]+)\}/g, '¬($1)')
    .replace(/\\bar\{([^}]+)\}/g, '$1̄')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\log/g, 'log')
    .replace(/\\pi/g, 'π')
    .replace(/\\mu/g, 'μ')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\tau/g, 'τ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\leq|\\le/g, '≤')
    .replace(/\\geq|\\ge/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\sim/g, '~')
    .replace(/\\propto/g, '∝')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\infty/g, '∞')
    .replace(/_\{([^}]+)\}/g, '_$1')
    .replace(/\^\{([^}]+)\}/g, '^$1')
    .replace(/\\,/g, ' ')
    .replace(/\\/g, '');
}

export function formatPlainPreview(text: string): string {
  return text
    .replace(/`/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\$([^$\n]+)\$/g, (_, inner: string) => formatLatexMath(inner));
}

function renderLatexPiece(expr: string, key: string): React.ReactNode {
  const cleaned = formatLatexMath(expr);
  const parts = cleaned.split(/(_[A-Za-z0-9α-ωΑ-Ω+.-]+|\^[A-Za-z0-9α-ωΑ-Ω+.-]+)/g);
  return (
    <span key={key} className="font-serif italic text-slate-900 dark:text-sky-200">
      {parts.map((p, i) => {
        if (p.startsWith('_') && p.length > 1) {
          return (
            <sub key={i} className="not-italic text-[0.76em]">
              {p.slice(1)}
            </sub>
          );
        }
        if (p.startsWith('^') && p.length > 1) {
          return (
            <sup key={i} className="not-italic text-[0.76em]">
              {p.slice(1)}
            </sup>
          );
        }
        return <React.Fragment key={i}>{p}</React.Fragment>;
      })}
    </span>
  );
}

function renderInline(
  line: string,
  highlights: TextHighlight[],
  onClickHighlight?: (hl: TextHighlight) => void,
  keyPrefix = 'ln'
): React.ReactNode[] {
  // Split by `code`, **bold**, and $inline math$
  const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*|\$[^$\n]+\$)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      const inner = tok.slice(1, -1);
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded bg-slate-200/75 px-1.5 py-0.5 font-mono text-[0.88em] text-[#1d3557] dark:bg-slate-700/80 dark:text-sky-300"
        >
          {renderWithHighlights(inner, highlights, onClickHighlight, `${keyPrefix}-ci-${idx}`)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      const inner = tok.slice(2, -2);
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-slate-900 dark:text-white"
        >
          {renderWithHighlights(inner, highlights, onClickHighlight, `${keyPrefix}-bi-${idx}`)}
        </strong>
      );
    }
    if (tok.startsWith('$') && tok.endsWith('$') && tok.length > 2) {
      return renderLatexPiece(tok.slice(1, -1), `${keyPrefix}-m-${idx}`);
    }
    return (
      <React.Fragment key={`${keyPrefix}-t-${idx}`}>
        {renderWithHighlights(tok, highlights, onClickHighlight, `${keyPrefix}-ti-${idx}`)}
      </React.Fragment>
    );
  });
}

export const RichText: React.FC<{
  content: string;
  highlights?: TextHighlight[];
  onClickHighlight?: (hl: TextHighlight) => void;
  className?: string;
}> = ({ content, highlights = [], onClickHighlight, className = '' }) => {
  // Handle fenced code blocks first
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className={`space-y-2 ${className}`}>
      {segments.map((seg, sIdx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3);
          const nl = inner.indexOf('\n');
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return (
            <pre
              key={`pre-${sIdx}`}
              className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100 dark:bg-slate-950"
            >
              <code>{code.trimEnd()}</code>
            </pre>
          );
        }

        const lines = seg.split('\n').map((l) => l.trim()).filter(Boolean);
        return lines.map((line, lIdx) => {
          const isBullet = /^[-*•]\s+/.test(line);
          const clean = isBullet ? line.replace(/^[-*•]\s+/, '') : line;
          if (isBullet) {
            return (
              <div key={`p-${sIdx}-${lIdx}`} className="flex items-start gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500/80" />
                <p className="m-0 flex-1">
                  {renderInline(clean, highlights, onClickHighlight, `${sIdx}-${lIdx}`)}
                </p>
              </div>
            );
          }
          return (
            <p key={`p-${sIdx}-${lIdx}`} className="m-0">
              {renderInline(clean, highlights, onClickHighlight, `${sIdx}-${lIdx}`)}
            </p>
          );
        });
      })}
    </div>
  );
};
