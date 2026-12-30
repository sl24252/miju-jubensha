import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  sanitizeRichHtml,
  sanitizeStyleString,
  splitRichTextIntoPages,
} from '../lib/richText';

const VOID_TAGS = new Set(['br', 'hr']);

const ALLOWED_RENDER_TAGS = new Set([
  'p',
  'br',
  'div',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'span',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
]);

function renderDomNode(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed' || tag === 'svg') {
    return null;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    renderDomNode(child, `${key}-${idx}`)
  );

  if (!ALLOWED_RENDER_TAGS.has(tag)) {
    return <React.Fragment key={key}>{children}</React.Fragment>;
  }

  const styleObj = sanitizeStyleString(el.getAttribute('style') || '');
  const props: Record<string, unknown> = { key };
  if (Object.keys(styleObj).length > 0) {
    props.style = styleObj;
  }

  // Add subtle typographic defaults matching dark-gold dossier aesthetic
  if (tag === 'h2') {
    props.className = 'text-lg font-serif text-[#E8C988] mt-3 mb-1.5 font-semibold';
  } else if (tag === 'h3') {
    props.className = 'text-base font-serif text-[#E6E8EF] mt-2.5 mb-1 font-medium';
  } else if (tag === 'p') {
    props.className = 'mb-2 last:mb-0';
  } else if (tag === 'ul') {
    props.className = 'list-disc pl-5 mb-2 space-y-1';
  } else if (tag === 'ol') {
    props.className = 'list-decimal pl-5 mb-2 space-y-1';
  } else if (tag === 'blockquote') {
    props.className = 'border-l-2 border-[#C8A25A]/60 pl-3 italic text-[#B8BEC9] my-2';
  } else if (tag === 'hr') {
    props.className = 'border-t border-[#2A2F3D] my-3';
  }

  if (VOID_TAGS.has(tag)) {
    return React.createElement(tag, props);
  }
  return React.createElement(tag, props, children);
}

function SafeHtmlNodes({ html }: { html: string }) {
  const nodes = useMemo(() => {
    const clean = sanitizeRichHtml(html);
    if (!clean) return [];
    if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
      return [clean.replace(/<[^>]*>/g, ' ')];
    }
    const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return [];
    return Array.from(root.childNodes).map((child, idx) => renderDomNode(child, `n-${idx}`));
  }, [html]);

  return <>{nodes}</>;
}

interface RichTextViewProps {
  content: string;
  className?: string;
  paginate?: boolean;
  maxCharsPerPage?: number;
  emptyText?: string;
}

export default function RichTextView({
  content,
  className = '',
  paginate = true,
  maxCharsPerPage = 420,
  emptyText = '暂无内容',
}: RichTextViewProps) {
  const pages = useMemo(() => {
    if (!content || !content.trim()) return [];
    if (!paginate) return [sanitizeRichHtml(content)];
    return splitRichTextIntoPages(content, maxCharsPerPage);
  }, [content, paginate, maxCharsPerPage]);

  const [pageIdx, setPageIdx] = useState(0);

  if (pages.length === 0) {
    return <p className={`text-sm text-[#717888] ${className}`}>{emptyText}</p>;
  }

  const safePageIdx = Math.min(pageIdx, pages.length - 1);
  const currentHtml = pages[safePageIdx] || '';

  return (
    <div className={className}>
      <div className="text-sm text-[#D1D5E0] leading-relaxed break-words">
        <SafeHtmlNodes html={currentHtml} />
      </div>

      {paginate && pages.length > 1 && (
        <div className="mt-4 pt-3 border-t border-[#2A2F3D] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={safePageIdx === 0}
            onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#2A2F3D] text-[#E6E8EF] hover:border-[#C8A25A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            上一页
          </button>

          <div className="flex items-center gap-2 text-xs text-[#9AA0B0]">
            <span>
              第 {safePageIdx + 1} / {pages.length} 页
            </span>
          </div>

          <button
            type="button"
            disabled={safePageIdx >= pages.length - 1}
            onClick={() => setPageIdx((p) => Math.min(pages.length - 1, p + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#2A2F3D] text-[#E6E8EF] hover:border-[#C8A25A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            下一页
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
