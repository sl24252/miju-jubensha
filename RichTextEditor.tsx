import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Palette,
  PenLine,
  RemoveFormatting,
  SeparatorHorizontal,
  Strikethrough,
  Underline,
} from 'lucide-react';
import {
  PAGE_BREAK_MARKER,
  plainTextToHtml,
  sanitizeRichHtml,
  splitRichTextIntoPages,
} from '../lib/richText';
import RichTextView from './RichTextView';

const COLOR_PRESETS = [
  '#E6E8EF',
  '#C8A25A',
  '#E88787',
  '#7CC39C',
  '#7BA9E0',
  '#C59EE8',
  '#E8B87D',
  '#9AA0B0',
];

const HIGHLIGHT_PRESETS = [
  'transparent',
  '#42351A',
  '#3A1F24',
  '#1C3328',
  '#1D2C42',
];

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  maxCharsPerPage?: number;
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = '在此输入内容，支持文字颜色、排版与分页…',
  minHeight = 140,
  maxCharsPerPage = 420,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>('');
  const [preview, setPreview] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);
  const [fontSize, setFontSize] = useState('3');

  const safeValue = useMemo(() => sanitizeRichHtml(value || ''), [value]);

  // Sync external changes into contentEditable only when value didn't come from typing here
  useEffect(() => {
    if (preview) return;
    const el = editorRef.current;
    if (!el) return;
    if (safeValue !== lastEmittedRef.current) {
      el.innerHTML = plainTextToHtml(safeValue);
      lastEmittedRef.current = safeValue;
    }
  }, [safeValue, preview]);

  const pageCount = useMemo(
    () => Math.max(1, splitRichTextIntoPages(safeValue, maxCharsPerPage).length),
    [safeValue, maxCharsPerPage]
  );

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeRichHtml(el.innerHTML);
    lastEmittedRef.current = clean;
    onChange(clean);
  };

  const exec = (command: string, commandValue?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const insertPageBreak = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand('insertHTML', false, `${PAGE_BREAK_MARKER}<p><br></p>`);
    emitChange();
  };

  const applyFontSize = (size: string) => {
    setFontSize(size);
    exec('fontSize', size);
  };

  return (
    <div className="border border-[#2A2F3D] bg-[#0D0F14] focus-within:border-[#C8A25A] transition-colors">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-b border-[#2A2F3D] bg-[#151820]">
        {!preview && (
          <>
            <select
              value={fontSize}
              onChange={(e) => applyFontSize(e.target.value)}
              title="字号"
              className="bg-[#0D0F14] border border-[#2A2F3D] text-[11px] text-[#E6E8EF] px-1.5 py-1 focus:outline-none focus:border-[#C8A25A]"
            >
              <option value="2">小号</option>
              <option value="3">正常</option>
              <option value="4">较大</option>
              <option value="5">标题</option>
            </select>

            <span className="w-px h-4 bg-[#2A2F3D] mx-0.5" />

            <ToolbarBtn title="加粗" onClick={() => exec('bold')}>
              <Bold className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="斜体" onClick={() => exec('italic')}>
              <Italic className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="下划线" onClick={() => exec('underline')}>
              <Underline className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="删除线" onClick={() => exec('strikeThrough')}>
              <Strikethrough className="w-3.5 h-3.5" />
            </ToolbarBtn>

            <span className="w-px h-4 bg-[#2A2F3D] mx-0.5" />

            {/* Font Color */}
            <div className="relative">
              <ToolbarBtn
                title="文字颜色"
                onClick={() => {
                  setShowColorPicker((v) => !v);
                  setShowHighlightPicker(false);
                }}
              >
                <Palette className="w-3.5 h-3.5 text-[#C8A25A]" />
              </ToolbarBtn>
              {showColorPicker && (
                <div className="absolute left-0 top-full mt-1 z-30 bg-[#151820] border border-[#2A2F3D] p-2 flex items-center gap-1.5 shadow-lg">
                  {COLOR_PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        exec('foreColor', color);
                        setShowColorPicker(false);
                      }}
                      title={color}
                      className="w-5 h-5 border border-[#2A2F3D] hover:scale-110 transition-transform cursor-pointer"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                  <label
                    title="自定义颜色"
                    className="w-5 h-5 border border-[#2A2F3D] overflow-hidden cursor-pointer flex items-center justify-center text-[9px] text-[#9AA0B0]"
                  >
                    +
                    <input
                      type="color"
                      className="sr-only"
                      onChange={(e) => {
                        exec('foreColor', e.target.value);
                        setShowColorPicker(false);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Highlight Color */}
            <div className="relative">
              <ToolbarBtn
                title="背景高亮"
                onClick={() => {
                  setShowHighlightPicker((v) => !v);
                  setShowColorPicker(false);
                }}
              >
                <Highlighter className="w-3.5 h-3.5" />
              </ToolbarBtn>
              {showHighlightPicker && (
                <div className="absolute left-0 top-full mt-1 z-30 bg-[#151820] border border-[#2A2F3D] p-2 flex items-center gap-1.5 shadow-lg">
                  {HIGHLIGHT_PRESETS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        exec('hiliteColor', bg);
                        setShowHighlightPicker(false);
                      }}
                      title={bg === 'transparent' ? '清除高亮' : bg}
                      className="w-5 h-5 border border-[#2A2F3D] hover:scale-110 transition-transform cursor-pointer text-[10px] text-[#9AA0B0] flex items-center justify-center"
                      style={{ backgroundColor: bg === 'transparent' ? '#0D0F14' : bg }}
                    >
                      {bg === 'transparent' ? '×' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className="w-px h-4 bg-[#2A2F3D] mx-0.5" />

            <ToolbarBtn title="左对齐" onClick={() => exec('justifyLeft')}>
              <AlignLeft className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="居中对齐" onClick={() => exec('justifyCenter')}>
              <AlignCenter className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="右对齐" onClick={() => exec('justifyRight')}>
              <AlignRight className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="两端对齐" onClick={() => exec('justifyFull')}>
              <AlignJustify className="w-3.5 h-3.5" />
            </ToolbarBtn>

            <span className="w-px h-4 bg-[#2A2F3D] mx-0.5" />

            <ToolbarBtn title="无序列表" onClick={() => exec('insertUnorderedList')}>
              <List className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="有序列表" onClick={() => exec('insertOrderedList')}>
              <ListOrdered className="w-3.5 h-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="插入分页符" onClick={insertPageBreak}>
              <SeparatorHorizontal className="w-3.5 h-3.5 text-[#C8A25A]" />
            </ToolbarBtn>
            <ToolbarBtn title="清除格式" onClick={() => exec('removeFormat')}>
              <RemoveFormatting className="w-3.5 h-3.5" />
            </ToolbarBtn>
          </>
        )}

        <div className="ml-auto flex items-center gap-2">
          <span className="text-[10px] text-[#9AA0B0]">预计 {pageCount} 页</span>
          <button
            type="button"
            onClick={() => setPreview((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[#2A2F3D] text-[#E6E8EF] hover:border-[#C8A25A] transition-colors cursor-pointer"
          >
            {preview ? (
              <>
                <PenLine className="w-3 h-3" />
                编辑
              </>
            ) : (
              <>
                <Eye className="w-3 h-3" />
                分页预览
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body */}
      {preview ? (
        <div className="p-3" style={{ minHeight }}>
          <RichTextView content={safeValue} paginate maxCharsPerPage={maxCharsPerPage} />
        </div>
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={() => {
            emitChange();
            setShowColorPicker(false);
            setShowHighlightPicker(false);
          }}
          data-placeholder={placeholder}
          style={{ minHeight }}
          className="px-3 py-2.5 text-sm text-[#E6E8EF] leading-relaxed focus:outline-none overflow-y-auto max-h-[360px] [&_hr]:border-t [&_hr]:border-dashed [&_hr]:border-[#C8A25A]/70 [&_hr]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1.5 empty:before:content-[attr(data-placeholder)] empty:before:text-[#555C6E]"
        />
      )}
    </div>
  );
}

function ToolbarBtn({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="p-1.5 text-[#9AA0B0] hover:text-[#E6E8EF] hover:bg-[#2A2F3D]/60 transition-colors cursor-pointer"
    >
      {children}
    </button>
  );
}
