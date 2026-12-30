import { useState } from 'react';
import { Eye } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1C202B] via-[#13161E] to-[#0D0E12] text-[#9EA2AE] ${className}`}
      >
        <Eye className="w-7 h-7 opacity-40 mb-2 text-[#C8A25A]" />
        {fallbackTitle && (
          <span className="text-xs tracking-wide opacity-75 px-4 text-center">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
