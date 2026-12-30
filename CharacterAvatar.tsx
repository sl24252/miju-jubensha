import { useState } from 'react';

interface CharacterAvatarProps {
  name: string;
  color: string;
  avatarUrl?: string;
  sizeClass?: string;
  textClass?: string;
}

export function CharacterAvatar({
  name,
  color,
  avatarUrl,
  sizeClass = 'h-10 w-10',
  textClass = 'text-sm',
}: CharacterAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-[#2A2F3D] object-cover`}
      />
    );
  }

  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full font-display ${textClass} font-bold text-[#0D0E12]`}
      style={{ backgroundColor: color }}
    >
      {name.slice(0, 1) || '角'}
    </div>
  );
}
