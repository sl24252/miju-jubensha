import { useEffect, useState } from 'react';
import { Lock, ArrowRight, RefreshCw, ChevronLeft, ChevronRight, ShieldAlert, Zap } from 'lucide-react';
import type { RoomListing, ScriptSummary, UserProfile } from '../types/game';
import { BUILTIN_ARTWORK, PHASE_LABELS } from '../lib/assets';
import { richTextToPlainText } from '../lib/richText';
import { SafeImage } from './SafeImage';
import { ProfileAvatar } from './ProfileAvatar';

const PAGE_SIZE = 6; // 2 rows × 3 columns on desktop

interface PaginationBarProps {
  page: number;
  totalPages: number;
  onChange: (nextPage: number) => void;
  totalItems: number;
}

function PaginationBar({ page, totalPages, onChange, totalItems }: PaginationBarProps) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#2A2F3D] pt-5">
      <span className="text-xs text-[#9EA2AE] tabular-nums">
        共 {totalItems} 项 · 第 {page} / {totalPages} 页
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(1, page - 1))}
          className="inline-flex items-center gap-1 rounded-md border border-[#2A2F3D] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          上一页
        </button>
        <div className="flex items-center gap-1">
          {Array.from({ length: totalPages }, (_, idx) => {
            const p = idx + 1;
            const active = p === page;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                className={`h-7 min-w-[1.75rem] rounded-md px-2 text-xs tabular-nums transition-colors ${
                  active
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
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          className="inline-flex items-center gap-1 rounded-md border border-[#2A2F3D] bg-[#151820] px-3 py-1.5 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] disabled:cursor-not-allowed disabled:opacity-40"
        >
          下一页
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

interface HomeLobbyProps {
  rooms: RoomListing[];
  scripts: ScriptSummary[];
  profile: UserProfile;
  playedScriptIds: Set<string>;
  announcementText?: string;
  allowCreateRoom?: boolean;
  onRefreshRooms: () => void;
  onQuickJoin: () => void;
  onOpenCreateRoom: (scriptId?: string) => void;
  onOpenJoinCode: () => void;
  onJoinRoom: (room: RoomListing) => void;
  onOpenLibrary: () => void;
  onInspectScript: (scriptId: string) => void;
  onOpenProfile: () => void;
}

export function HomeLobby({
  rooms,
  scripts,
  profile,
  playedScriptIds,
  announcementText,
  allowCreateRoom = true,
  onRefreshRooms,
  onQuickJoin,
  onOpenCreateRoom,
  onOpenJoinCode,
  onJoinRoom,
  onOpenLibrary,
  onInspectScript,
  onOpenProfile,
}: HomeLobbyProps) {
  const [roomPage, setRoomPage] = useState(1);
  const [scriptPage, setScriptPage] = useState(1);

  const totalRoomPages = Math.max(1, Math.ceil(rooms.length / PAGE_SIZE));
  const totalScriptPages = Math.max(1, Math.ceil(scripts.length / PAGE_SIZE));

  useEffect(() => {
    if (roomPage > totalRoomPages) setRoomPage(totalRoomPages);
  }, [roomPage, totalRoomPages]);

  useEffect(() => {
    if (scriptPage > totalScriptPages) setScriptPage(totalScriptPages);
  }, [scriptPage, totalScriptPages]);

  const pagedRooms = rooms.slice(
    (roomPage - 1) * PAGE_SIZE,
    roomPage * PAGE_SIZE
  );
  const pagedScripts = scripts.slice(
    (scriptPage - 1) * PAGE_SIZE,
    scriptPage * PAGE_SIZE
  );

  return (
    <div className="animate-fade-in">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#2A2F3D]/80">
        <div className="absolute inset-0">
          <SafeImage
            src={BUILTIN_ARTWORK.heroParlor}
            alt="夜雨中的古典侦探书斋与火漆信封"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0D0E12]/96 via-[#0D0E12]/78 to-[#0D0E12]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E12] via-transparent to-[#0D0E12]/40" />
        </div>

        {/* Top-Right Player Profile Entry */}
        <div className="absolute right-4 top-4 z-20 pt-[env(safe-area-inset-top)] sm:right-6 sm:top-6 lg:right-8">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex max-w-[180px] items-center gap-2 rounded-full border border-[#C8A25A]/50 bg-[#0D0E12]/80 py-1 pl-1 pr-3 text-left shadow-lg backdrop-blur-md transition-colors hover:border-[#C8A25A] hover:bg-[#151820]/95 sm:max-w-[220px]"
            aria-label="打开个人档案中心"
          >
            <ProfileAvatar
              avatarId={profile.avatar}
              sizeClass="h-8 w-8"
              textClass="text-base"
              alt={profile.nickname}
            />
            <span className="truncate text-xs font-medium text-[#F2EDE4] sm:text-sm">
              {profile.nickname}
            </span>
          </button>
        </div>

        <div className="relative flex min-h-[500px] w-full flex-col justify-center px-4 py-20 sm:px-6 lg:min-h-[560px] lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-4 text-sm tracking-[0.2em] text-[#C8A25A]">
              在线沉浸式剧本杀 · 实景搜证与创作平台
            </p>
            <h1
              className="font-display text-4xl font-bold leading-[1.18] tracking-wide text-[#F2EDE4] sm:text-5xl lg:text-[3.5rem]"
              style={{ textWrap: 'balance' }}
            >
              入局者，皆有秘密
            </h1>
            <p className="mt-6 max-w-xl text-base leading-[1.75] text-[#C5C7CF]">
              创建私密房间并邀请好友同桌推理，支持实时语音连麦、玩家自由选择角色、多场景热点线索搜证、秘密投票与真相复盘。
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              {allowCreateRoom && (
                <button
                  onClick={() => onOpenCreateRoom()}
                  className="rounded-md bg-[#C8A25A] px-6 py-3 text-sm font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571] whitespace-nowrap"
                >
                  创建房间
                </button>
              )}
              <button
                onClick={onOpenJoinCode}
                className="rounded-md border border-[#3D4457] bg-[#151820]/80 px-5 py-3 text-sm font-medium text-[#F2EDE4] transition-colors hover:border-[#C8A25A] hover:text-[#C8A25A] whitespace-nowrap"
              >
                输入邀请码
              </button>
            </div>
          </div>
        </div>
      </section>

      {announcementText && (
        <div className="border-b border-[#C8A25A]/30 bg-[#151820] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex w-full items-center gap-2 text-xs text-[#E7D3A5]">
            <span className="shrink-0 font-semibold text-[#C8A25A]">系统公告：</span>
            <span className="min-w-0 break-words">{announcementText}</span>
          </div>
        </div>
      )}

      {/* Active Rooms Section (2×3 Compact Grid with Auto-Pagination) */}
      <section className="w-full px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between gap-4 border-b border-[#2A2F3D] pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F2EDE4]">
              当前开放房间
            </h2>
            <p className="mt-1 text-sm text-[#9EA2AE]">
              可直接加入公开对局，或使用好友分享的邀请码进入专属房间。
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button
              onClick={onRefreshRooms}
              className="flex items-center gap-1.5 text-sm text-[#9EA2AE] transition-colors hover:text-[#F2EDE4] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
              刷新列表
            </button>
            <button
              type="button"
              onClick={onQuickJoin}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#C8A25A] px-3 py-1.5 text-xs font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571] whitespace-nowrap shrink-0"
            >
              <Zap className="h-3.5 w-3.5" />
              快速加入
            </button>
          </div>
        </div>

        {rooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#2A2F3D] bg-[#151820] px-6 py-14 text-center">
            <p className="text-base text-[#F2EDE4]">暂时没有进行中的房间</p>
            <p className="mt-1.5 text-sm text-[#9EA2AE]">
              挑选一部心仪的剧本，创建房间并邀请好友开启今晚的推理。
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:gap-5">
              {pagedRooms.map((room) => (
                <article
                  key={room.id}
                  className="group flex overflow-hidden rounded-lg border border-[#2A2F3D] bg-[#151820] transition-colors hover:border-[#C8A25A]/60"
                >
                  <div className="relative w-24 shrink-0 overflow-hidden bg-[#0D0E12] sm:w-28 xl:w-32">
                    <SafeImage
                      src={room.scriptCoverUrl}
                      alt={room.scriptTitle}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#151820]/60" />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#9EA2AE] tabular-nums">
                        <span className="truncate text-[#C8A25A]">{room.scriptTitle}</span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[#C5C7CF]">
                          {room.hasPassword && (
                            <Lock className="h-3 w-3 text-[#C8A25A]" aria-label="设有密码" />
                          )}
                          <span>{PHASE_LABELS[room.phase]}</span>
                        </span>
                      </div>
                      <h3 className="mt-1 truncate font-display text-base font-semibold text-[#F2EDE4]">
                        {room.name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#9EA2AE] tabular-nums">
                        <span>邀请码 {room.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {room.playerCount}/{room.maxPlayers} 人
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#2A2F3D]/80 pt-2.5">
                      <button
                        type="button"
                        onClick={() => onInspectScript(room.scriptId)}
                        className="rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1 text-xs text-[#C5C7CF] transition-colors hover:border-[#C8A25A] hover:text-[#E7D3A5] whitespace-nowrap"
                      >
                        剧本详情
                      </button>
                      {room.phase === 'lobby' ? (
                        <button
                          onClick={() => onJoinRoom(room)}
                          className="rounded-md border border-[#3D4457] px-3 py-1 text-xs text-[#F2EDE4] transition-colors hover:border-[#C8A25A] hover:text-[#C8A25A] whitespace-nowrap"
                        >
                          加入房间
                        </button>
                      ) : (
                        <span className="rounded-md border border-[#2A2F3D] bg-[#0D0E12] px-2.5 py-1 text-[11px] text-[#8D92A0] whitespace-nowrap">
                          游戏进行中 · 不可进入
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <PaginationBar
              page={roomPage}
              totalPages={totalRoomPages}
              totalItems={rooms.length}
              onChange={setRoomPage}
            />
          </>
        )}
      </section>

      {/* Featured Scripts (2×3 Compact Grid with Auto-Pagination) */}
      <section className="w-full px-4 pb-20 pt-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between gap-4 border-b border-[#2A2F3D] pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F2EDE4]">
              精选剧本库
            </h2>
            <p className="mt-1 text-sm text-[#9EA2AE]">
              每部剧本均含完整人物秘密档案、多场景实景线索与真相时间线。
            </p>
          </div>
          <button
            onClick={onOpenLibrary}
            className="flex items-center gap-1 text-sm text-[#C8A25A] transition-colors hover:text-[#D8B571] whitespace-nowrap shrink-0"
          >
            浏览全部剧本
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 2xl:gap-5">
          {pagedScripts.map((script) => (
            <article
              key={script.id}
              className="group overflow-hidden rounded-xl border border-[#2A2F3D] bg-[#151820] transition-colors hover:border-[#C8A25A]/70"
            >
              <button
                type="button"
                onClick={() => onInspectScript(script.id)}
                className="flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A25A]"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#0D0E12]">
                  <SafeImage
                    src={script.coverUrl}
                    alt={script.title}
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  {playedScriptIds.has(script.id) && (
                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-[#C8A25A]/65 bg-[#0D0E12]/90 px-2 py-0.5 text-[11px] font-medium text-[#E7D3A5] shadow backdrop-blur-sm">
                      <ShieldAlert className="h-3 w-3 text-[#C8A25A]" />
                      已玩过（防剧透）
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 px-3.5 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="min-w-0 truncate font-display text-base font-semibold text-[#F2EDE4] transition-colors group-hover:text-[#E7D3A5]">
                      {script.title}
                    </h3>
                    <div className="shrink-0 text-[11px] text-[#9EA2AE] tabular-nums whitespace-nowrap">
                      <span>{script.maxPlayers}人本</span>
                      <span className="mx-1" aria-hidden="true">·</span>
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

        <PaginationBar
          page={scriptPage}
          totalPages={totalScriptPages}
          totalItems={scripts.length}
          onChange={setScriptPage}
        />
      </section>
    </div>
  );
}
