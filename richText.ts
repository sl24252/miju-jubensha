export const PAGE_BREAK_MARKER = '<hr data-page-break="true">';

export const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'div',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'span',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
  'font',
]);

const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)|[a-zA-Z]{3,20})$/;
const SAFE_ALIGN_RE = /^(left|center|right|justify)$/;
const SAFE_FONT_SIZE_RE = /^(\d{1,2}(\.\d+)?(px|em|rem|%)|small|medium|large|x-large|xx-large)$/;
const SAFE_DECORATION_RE = /^(none|underline|line-through|underline line-through|line-through underline)$/;
const SAFE_FONT_WEIGHT_RE = /^(normal|bold|bolder|lighter|[1-9]00)$/;
const SAFE_FONT_STYLE_RE = /^(normal|italic|oblique)$/;

const LEGACY_FONT_SIZE_MAP: Record<string, string> = {
  '1': '12px',
  '2': '13px',
  '3': '15px',
  '4': '17px',
  '5': '20px',
  '6': '24px',
  '7': '28px',
};

export function hasHtmlTags(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function plainTextToHtml(text: string): string {
  if (!text) return '';
  if (hasHtmlTags(text)) return text;
  const paragraphs = text.split(/\n{1,}/);
  return paragraphs
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p><br></p>'))
    .join('');
}

export function sanitizeStyleString(rawStyle: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawStyle) return out;
  for (const part of rawStyle.split(';')) {
    const colonIdx = part.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = part.slice(0, colonIdx).trim().toLowerCase();
    const val = part.slice(colonIdx + 1).trim();
    if (!val) continue;
    if (prop === 'color' && SAFE_COLOR_RE.test(val)) out.color = val;
    else if (prop === 'background-color' && SAFE_COLOR_RE.test(val)) out.backgroundColor = val;
    else if (prop === 'text-align' && SAFE_ALIGN_RE.test(val.toLowerCase())) out.textAlign = val.toLowerCase();
    else if (prop === 'font-size' && SAFE_FONT_SIZE_RE.test(val.toLowerCase())) out.fontSize = val.toLowerCase();
    else if (prop === 'text-decoration' && SAFE_DECORATION_RE.test(val.toLowerCase())) out.textDecoration = val.toLowerCase();
    else if (prop === 'font-weight' && SAFE_FONT_WEIGHT_RE.test(val.toLowerCase())) out.fontWeight = val.toLowerCase();
    else if (prop === 'font-style' && SAFE_FONT_STYLE_RE.test(val.toLowerCase())) out.fontStyle = val.toLowerCase();
  }
  return out;
}

export function serializeStyleMap(styleMap: Record<string, string>): string {
  const keyMap: Record<string, string> = {
    color: 'color',
    backgroundColor: 'background-color',
    textAlign: 'text-align',
    fontSize: 'font-size',
    textDecoration: 'text-decoration',
    fontWeight: 'font-weight',
    fontStyle: 'font-style',
  };
  return Object.entries(styleMap)
    .map(([k, v]) => `${keyMap[k] || k}: ${v}`)
    .join('; ');
}

function sanitizeNodeToHtml(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  // Drop dangerous container elements completely along with their content
  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed' || tag === 'svg') {
    return '';
  }

  const childrenHtml = Array.from(el.childNodes).map(sanitizeNodeToHtml).join('');

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === 'br') return '<br>';
  if (tag === 'hr') {
    const isBreak = el.getAttribute('data-page-break') === 'true';
    return isBreak ? PAGE_BREAK_MARKER : '<hr>';
  }

  // Convert legacy <font> tags to <span> with safe inline styles
  let normalizedTag = tag === 'strike' ? 's' : tag;
  const styleMap = sanitizeStyleString(el.getAttribute('style') || '');
  if (tag === 'font') {
    normalizedTag = 'span';
    const colorAttr = el.getAttribute('color');
    if (colorAttr && SAFE_COLOR_RE.test(colorAttr.trim())) {
      styleMap.color = colorAttr.trim();
    }
    const sizeAttr = el.getAttribute('size');
    if (sizeAttr && LEGACY_FONT_SIZE_MAP[sizeAttr.trim()]) {
      styleMap.fontSize = LEGACY_FONT_SIZE_MAP[sizeAttr.trim()];
    }
  }

  const alignAttr = el.getAttribute('align');
  if (alignAttr && SAFE_ALIGN_RE.test(alignAttr.trim().toLowerCase())) {
    styleMap.textAlign = alignAttr.trim().toLowerCase();
  }

  const styleStr = serializeStyleMap(styleMap);
  const attrStr = styleStr ? ` style="${escapeHtml(styleStr)}"` : '';
  return `<${normalizedTag}${attrStr}>${childrenHtml}</${normalizedTag}>`;
}

export function sanitizeRichHtml(input: string): string {
  if (!input) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return input;
  }
  const normalized = plainTextToHtml(input);
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${normalized}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';
  return Array.from(root.childNodes).map(sanitizeNodeToHtml).join('');
}

export function richTextToPlainText(input: string): string {
  if (!input) return '';
  if (!hasHtmlTags(input)) return input;
  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(`<div>${input}</div>`, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return input.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface PaginatedBlock {
  html: string;
  textLength: number;
}

/**
 * Splits rich HTML into pages respecting explicit `<hr data-page-break="true">` markers
 * and automatically breaking long sections by character count.
 */
export function splitRichTextIntoPages(input: string, maxCharsPerPage = 420): string[] {
  if (!input || !input.trim()) return [];
  const safeHtml = sanitizeRichHtml(input);
  if (!safeHtml.trim()) return [];

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    const rawParts = safeHtml.split(/<hr\s+data-page-break="true"\s*\/?>/i);
    return rawParts.map((p) => p.trim()).filter(Boolean);
  }

  const doc = new DOMParser().parseFromString(`<div>${safeHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return [safeHtml];

  const blocks: Array<{ kind: 'break' } | { kind: 'node'; html: string; len: number }> = [];
  Array.from(root.childNodes).forEach((child) => {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as Element;
      if (el.tagName.toLowerCase() === 'hr' && el.getAttribute('data-page-break') === 'true') {
        blocks.push({ kind: 'break' });
        return;
      }
      const html = el.outerHTML;
      const len = (el.textContent || '').trim().length;
      if (len > 0 || /<br|<hr/i.test(html)) {
        blocks.push({ kind: 'node', html, len });
      }
    } else if (child.nodeType === Node.TEXT_NODE) {
      const txt = (child.textContent || '').trim();
      if (txt) {
        blocks.push({ kind: 'node', html: `<p>${escapeHtml(txt)}</p>`, len: txt.length });
      }
    }
  });

  if (blocks.length === 0) return [];

  const pages: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  const flush = () => {
    const joined = current.join('').trim();
    if (joined) pages.push(joined);
    current = [];
    currentLen = 0;
  };

  for (const block of blocks) {
    if (block.kind === 'break') {
      flush();
      continue;
    }

    // If a single block is huge and current page already has content, push it to the next page
    if (current.length > 0 && currentLen + block.len > maxCharsPerPage) {
      flush();
    }

    current.push(block.html);
    currentLen += Math.max(block.len, 24); // count empty/short lines slightly so pages don't grow infinitely tall

    if (currentLen >= maxCharsPerPage) {
      flush();
    }
  }
  flush();

  return pages.length > 0 ? pages : [safeHtml];
}
