import React, { useState } from 'react';
import { Music2 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt?: string;
  className?: string;
  playing?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt = 'cover',
  className = 'w-11 h-11 rounded-lg',
  playing = false,
  size = 'sm',
}) => {
  const [errored, setErrored] = useState(false);

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none bg-gradient-to-br from-[#FA243C]/85 via-[#FF5E7E]/75 to-[#5E5CE6]/85 flex items-center justify-center ${className}`}
    >
      {src && !errored ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setErrored(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Music2
          className="text-white/90"
          size={size === 'lg' ? 54 : size === 'md' ? 28 : 18}
          strokeWidth={1.8}
        />
      )}

      {playing && (
        <div className="absolute inset-0 bg-black/38 flex items-end justify-center gap-[3px] pb-2.5">
          <span className="w-[3px] h-3.5 rounded-full bg-white eq-bar-1 origin-bottom" />
          <span className="w-[3px] h-4 rounded-full bg-white eq-bar-2 origin-bottom" />
          <span className="w-[3px] h-3 rounded-full bg-white eq-bar-3 origin-bottom" />
        </div>
      )}
    </div>
  );
};
