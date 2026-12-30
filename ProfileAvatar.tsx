import { getAvatarOption, isCustomAvatarDataUrl } from '../lib/profile';

interface ProfileAvatarProps {
  avatarId?: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
  alt?: string;
  showRing?: boolean;
}

export function ProfileAvatar({
  avatarId,
  sizeClass = 'h-9 w-9',
  textClass = 'text-lg',
  className = '',
  alt,
  showRing = true,
}: ProfileAvatarProps) {
  const isCustom = isCustomAvatarDataUrl(avatarId);
  const option = getAvatarOption(avatarId);

  if (isCustom && avatarId) {
    return (
      <span
        className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-[#151820] ${sizeClass} ${className}`}
        style={{
          boxShadow: showRing ? 'inset 0 0 0 1.5px rgba(200, 162, 90, 0.65)' : undefined,
        }}
      >
        <img
          src={avatarId}
          alt={alt || '玩家头像'}
          className="h-full w-full object-cover object-center"
        />
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={alt || '玩家头像'}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full ${sizeClass} ${className}`}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${option.bgFrom}, ${option.bgTo})`,
        boxShadow: showRing ? `inset 0 0 0 1.5px ${option.ring}88` : undefined,
      }}
    >
      <span className={`leading-none ${textClass}`}>{option.emoji}</span>
    </span>
  );
}
