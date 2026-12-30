import { X, Trophy, Swords } from 'lucide-react';
import type { PlayerState } from '../types/game';
import { getAvatarOption } from '../lib/profile';
import { ProfileAvatar } from './ProfileAvatar';

interface PublicProfileCardProps {
  player: PlayerState;
  roleName?: string;
  isSelf?: boolean;
  onClose: () => void;
  onEditSelf?: () => void;
}

export function PublicProfileCard({
  player,
  roleName,
  isSelf = false,
  onClose,
  onEditSelf,
}: PublicProfileCardProps) {
  const avatarOpt = getAvatarOption(player.avatar);
  const totalGames = player.totalGames ?? 0;
  const winRate = player.winRate ?? 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="animate-fade-in relative w-full max-w-sm overflow-hidden rounded-2xl border border-[#C8A25A]/45 bg-[#151820] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-20 w-full opacity-90"
          style={{
            background: `linear-gradient(135deg, ${avatarOpt.bgFrom}, #0D0E12 75%)`,
          }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭名片"
          className="absolute right-3 top-3 rounded-full bg-black/45 p-1.5 text-[#C5C7CF] transition-colors hover:bg-black/70 hover:text-[#F2EDE4]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="px-5 pb-5">
          <div className="-mt-10 flex items-end gap-3.5">
            <div className="rounded-full bg-[#151820] p-1 shadow-lg">
              <ProfileAvatar
                avatarId={player.avatar}
                sizeClass="h-16 w-16"
                textClass="text-3xl"
                alt={player.name}
              />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate font-display text-lg font-bold text-[#F2EDE4]">
                  {player.name}
                </h3>
                {player.isHost && (
                  <span className="shrink-0 rounded border border-[#C8A25A]/50 bg-[#C8A25A]/15 px-1.5 py-0.5 text-[10px] text-[#E7D3A5]">
                    房主
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-[#9EA2AE]">
                {roleName ? `本局角色：${roleName}` : player.isSpectator ? '旁观中' : '等待选角'}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#2A2F3D] pt-4">
            <div className="flex items-center gap-2.5 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2.5">
              <Swords className="h-4 w-4 shrink-0 text-[#C8A25A]" />
              <div>
                <div className="text-[11px] text-[#8D92A0]">总场次</div>
                <div className="font-mono text-base font-semibold text-[#F2EDE4] tabular-nums">
                  {totalGames}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-lg border border-[#2A2F3D] bg-[#0D0E12] px-3 py-2.5">
              <Trophy className="h-4 w-4 shrink-0 text-[#7CA88A]" />
              <div>
                <div className="text-[11px] text-[#8D92A0]">历史胜率</div>
                <div className="font-mono text-base font-semibold text-[#F2EDE4] tabular-nums">
                  {winRate}%
                </div>
              </div>
            </div>
          </div>

          {isSelf && onEditSelf && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditSelf();
              }}
              className="mt-4 w-full rounded-lg bg-[#C8A25A] py-2 text-xs font-medium text-[#0D0E12] transition-colors hover:bg-[#D8B571]"
            >
              打开我的档案中心
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
