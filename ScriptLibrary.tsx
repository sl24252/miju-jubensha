import { useEffect, useMemo, useState } from 'react';
import { X, Search, ArrowLeft, ChevronLeft, ChevronRight, ShieldAlert } from 'lucide-react';
import type { DifficultyLevel, ScriptDef, ScriptSummary } from '../types/game';
import { richTextToPlainText } from '../lib/richText';
import { SafeImage } from './SafeImage';
import { CharacterAvatar } from './CharacterAvatar';
import RichTextView from './RichTextView';

const PAGE_SIZE = 6;

interface ScriptLibraryProps {
  scripts: ScriptSummary[];
  playedScriptIds?: Set<string>;
  initialDetailId?: string | null;
  onClearInitialDetail?: () => void;
  onBackHome?: () => void;
  onCreateRoom: (scriptId: string) => void;
  onFetchScriptDetail: (scriptId: string) => Promise<ScriptDef | null>;
  pickForRoomName?: string;
  currentRoomScriptId?: string;
  onBackToRoom?: () => void;
  onSelectScriptForRoom?: (scriptId: string) => void;
  createRoomMode?: boolean;
}

export function ScriptLibrary({
  scripts,
  playedScriptIds,
  initialDetailId,
  onClearInitialDetail,
  onBackHome,
  onCreateRoom,
  onFetchScriptDetail,
  pickForRoomName,
  currentRoomScriptId,
  onBackToRoom,
  onSelectScriptForRoom,
  createRoomMode = false,
}: ScriptLibraryProps) {
  const isRoomPicker = Boolean(onSelectScriptForRoom);
  const [difficulty, setDifficulty] = useState<'全部' | DifficultyLevel>('全部');
  const [genre, setGenre] = useState<string>('全部');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<ScriptDef | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [page, setPage] = useState(1);

  const genres = useMemo(() => {
    const set = new Set<string>();
    scripts.forEach((s) => set.add(s.genre));
    return ['全部', ...Array.from(set)];
  }, [scripts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scripts.filter((s) => {
      if (difficulty !== '全部' && s.difficulty !== difficulty) return false;
      if (genre !== '全部' && s.genre !== genre) return false;
      const plainSynopsis = richTextToPlainText(s.synopsis).toLowerCase();
      if (
        q &&
        !s.title.toLowerCase().includes(q) &&
        !plainSynopsis.includes(q) &&
        !s.genre.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scripts, difficulty, genre, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    setPage(1);
  }, [difficulty, genre, query]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pagedScripts = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openDetail = async (id: string) => {
    setLoadingDetail(true);
    try {
      const full = await onFetchScriptDetail(id);
      if (full) setDetail(full);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (initialDetailId) {
      void openDetail(initialDetailId);
      onClearInitialDetail?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDetailId]);

  return (
    <div className="w-full px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#2A2F3D] pb-8 lg:flex-row lg:items-end">
        <div>
          {isRoomPicker && onBackToRoom ? (
            <button
              onClick={onBackToRoom}
              className="mb-4 inline-flex items-center gap-1.5 text-sm text-[#C8A25A] transition-colors hover:text-[#E7D3A5]"
            >
              <ArrowLeft className="h-4 w-4" />
              返回房间{pickForRoomName ? `「${pickForRoomName}」` : ''}
            </button>
          ) : (
            onBackHome && (
              <button
                onClick={onBackHome}
                className="mb-4 inline-flex items-center gap-1.5 text-sm text-[#9EA2AE] transition-colors hover:text-[#F2EDE4]"
              >
                <ArrowLeft className="h-4 w-4" />
                返回大厅
              </button>
            )
          )}
          <h1 className="font-display text-3xl font-bold text-[#F2EDE4]">
            {isRoomPicker
              ? '挑选替换剧本'
              : createRoomMode
                ? '选择剧本并创建房间'
                : '剧本库'}
          </h1>
          <p className="mt-2 text-sm text-[#9EA2AE]">
            {isRoomPicker
              ? `正在为房间「${pickForRoomName || '当前对局'}」替换剧本，点击下方任意剧本即可完成替换并返回房间。`
              : createRoomMode
                ? `请从下方挑选一部剧本，点击「创建房间」即可设定房间并开局（共收录 ${scripts.length} 部剧本）。`
                : `共收录 ${scripts.length} 部剧本，点击剧本可查看故事背景与登场角色介绍，或直接创建房间开局。`}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#151820] p-1">
            {(['全部', '新手', '进阶', '硬核'] as const).map((lv) => (
              <button
                key={lv}
                onClick={() => setDifficulty(lv)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  difficulty === lv
                    ? 'bg-[#2A2F3D] text-[#F2EDE4]'
                    : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                }`}
              >
                {lv}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#151820] p-1">
            {genres.map((g) => (
              <button
                key={g}
                onClick={() => setGenre(g)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  genre === g
                    ? 'bg-[#2A2F3D] text-[#F2EDE4]'
                    : 'text-[#9EA2AE] hover:text-[#F2EDE4]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full md:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#5A5F6E]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索剧本名称或题材"
            className="w-full rounded-md border border-[#2A2F3D] bg-[#151820] py-2 pl-9 pr-3 text-sm text-[#F2EDE4] placeholder-[#5A5F6E] focus:border-[#C8A25A] focus:outline-none"
          />
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="mt-12 rounded-xl border border-[#2A2F3D] bg-[#151820] py-16 text-center text-sm text-[#9EA2AE]">
          未找到符合筛选条件的剧本。
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-col gap-3">
            {pagedScripts.map((script) => (
              <article
                key={script.id}
                className="group overflow-hidden rounded-xl border border-[#2A2F3D] bg-[#151820] transition-colors hover:border-[#C8A25A]/70"
              >
                <button
                  type="button"
                  onClick={() => void openDetail(script.id)}
                  className="flex w-full items-center gap-4 p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A] sm:p-3"
                >
                  <div className="relative aspect-[16/9] w-32 shrink-0 overflow-hidden rounded-lg bg-[#0D0E12] sm:w-44">
                    <SafeImage
                      src={script.coverUrl}
                      alt={script.title}
                      className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 pr-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <h2 className="min-w-0 truncate font-display text-base font-semibold text-[#F2EDE4] transition-colors group-hover:text-[#E7D3A5]">
                          {script.title}
                        </h2>
                        {playedScriptIds?.has(script.id) && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[#C8A25A]/55 bg-[#C8A25A]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#E7D3A5] whitespace-nowrap">
                            <ShieldAlert className="h-3 w-3 text-[#C8A25A]" />
                            已玩过（防剧透）
                          </span>
                        )}
                      </div>
                      <div className="shrink-0 text-xs text-[#9EA2AE] tabular-nums whitespace-nowrap">
                        <span>{script.maxPlayers}人本</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{script.duration}</span>
                      </div>
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#9EA2AE]">
                      {richTextToPlainText(script.synopsis)}
                    </p>
                  </div>
                </button>
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#2A2F3D] pt-5">
              <span className="text-xs text-[#9EA2AE] tabular-nums">
                共 {filtered.length} 部剧本 · 第 {page} / {totalPages} 页
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-[#2A2F3D] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  上一页
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, idx) => {
                    const p = idx + 1;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p)}
                        className={`h-7 min-w-[1.75rem] rounded-md px-2 text-xs tabular-nums transition-colors ${
                          p === page
                            ? 'bg-[#C8A25A] font-semibold text-[#0D0E12]'
                            : 'border border-[#2A2F3D] bg-[#151820] text-[#C5C7CF] hover:border-[#C8A25A]'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-[#2A2F3D] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  下一页
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Script Detail Modal */}
      {(detail || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-fade-in my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#2A2F3D] bg-[#151820] shadow-2xl sm:max-h-[88dvh]">
            {loadingDetail && !detail ? (
              <div className="py-20 text-center text-sm text-[#9EA2AE]">
                正在载入剧本档案…
              </div>
            ) : (
              detail && (
                <>
                  <div className="relative h-48 w-full shrink-0 overflow-hidden sm:h-56">
                    <SafeImage
                      src={detail.coverUrl}
                      alt={detail.title}
                      className="h-full w-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#151820] via-[#151820]/45 to-transparent" />
                    <div className="absolute right-4 top-4 flex items-center gap-2">
                      <button
                        disabled={isRoomPicker && detail.id === currentRoomScriptId}
                        onClick={() => {
                          const id = detail.id;
                          setDetail(null);
                          if (isRoomPicker && onSelectScriptForRoom) {
                            onSelectScriptForRoom(id);
                          } else {
                            onCreateRoom(id);
                          }
                        }}
                        className="rounded-md bg-[#C8A25A] px-3.5 py-1.5 text-xs font-medium text-[#0D0E12] shadow transition-colors hover:bg-[#D8B571] disabled:cursor-not-allowed disabled:bg-[#2A2F3D] disabled:text-[#8D92A0] whitespace-nowrap"
                      >
                        {isRoomPicker
                          ? detail.id === currentRoomScriptId
                            ? '当前正在使用'
                            : '选择替换此剧本'
                          : '创建房间'}
                      </button>
                      <button
                        onClick={() => setDetail(null)}
                        aria-label="关闭详情"
                        className="rounded-md bg-black/50 p-1.5 text-[#F2EDE4] hover:bg-black/70"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="absolute bottom-5 left-6 right-6">
                      <div className="text-xs text-[#C8A25A] tabular-nums">
                        {detail.genre} · {detail.difficulty} · {detail.maxPlayers}人本 · {detail.duration}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-2xl font-bold text-[#F2EDE4] sm:text-3xl">
                          {detail.title}
                        </h2>
                        {playedScriptIds?.has(detail.id) && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#C8A25A]/65 bg-[#0D0E12]/85 px-2 py-0.5 text-xs font-medium text-[#E7D3A5]">
                            <ShieldAlert className="h-3.5 w-3.5 text-[#C8A25A]" />
                            已玩过（防剧透）
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6 p-5 sm:space-y-8 sm:p-6">
                    <div>
                      <h3 className="text-sm font-medium text-[#C8A25A]">
                        故事背景
                      </h3>
                      <RichTextView
                        content={detail.synopsis}
                        paginate
                        maxCharsPerPage={420}
                        className="mt-2"
                      />
                      <p className="mt-3 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4 text-sm leading-relaxed text-[#C5C7CF]">
                        <span className="font-medium text-[#F2EDE4]">
                          案发简报（{detail.victimName}）：
                        </span>
                        {detail.victimSummary}
                      </p>
                    </div>

                    <div>
                      <h3 className="mb-3 text-sm font-medium text-[#C8A25A]">
                        登场角色（{detail.characters.length} 人）
                      </h3>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {detail.characters.map((ch) => (
                          <div
                            key={ch.id}
                            className="rounded-lg border border-[#2A2F3D] bg-[#0D0E12] p-4"
                          >
                            <div className="flex items-center gap-3">
                              <CharacterAvatar
                                name={ch.name}
                                color={ch.avatarColor}
                                avatarUrl={ch.avatarUrl}
                                sizeClass="h-9 w-9"
                                textClass="text-sm"
                              />
                              <div>
                                <div className="text-sm font-medium text-[#F2EDE4]">
                                  {ch.name}
                                </div>
                                <div className="text-xs text-[#9EA2AE]">
                                  {ch.title} · {ch.gender} · {ch.age}岁
                                </div>
                              </div>
                            </div>
                            <p className="mt-2.5 text-xs leading-relaxed text-[#9EA2AE]">
                              {ch.publicBio}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
