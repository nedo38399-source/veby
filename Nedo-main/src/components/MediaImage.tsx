import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { sanitizeMediaUrl } from '../utils/imageCompressor';

interface MediaImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackText?: string;
}

export const MediaImage: React.FC<MediaImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackText,
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeMediaUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-violet-600/15 via-blue-600/15 to-cyan-500/15 text-slate-600 dark:text-slate-300 ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="w-6 h-6 opacity-60" />
        {fallbackText && (
          <span className="mt-1.5 text-xs font-medium opacity-75 px-2 text-center truncate max-w-full">
            {fallbackText}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const AmbientImageBackdrop: React.FC<{
  src?: string;
  className?: string;
}> = ({
  src,
  className = 'absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45',
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeMediaUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) return null;

  return (
    <img
      src={safeSrc}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const UserAvatar: React.FC<{
  src?: string;
  name: string;
  sizeClass?: string;
}> = ({ src, name, sizeClass = 'w-10 h-10' }) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeMediaUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const initials = (name || 'V')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'V';

  if (!safeSrc || failed) {
    return (
      <div
        className={`${sizeClass} aspect-square rounded-full overflow-hidden bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 text-white font-display font-bold flex items-center justify-center shrink-0 select-none text-xs`}
        aria-label={name}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} aspect-square rounded-full overflow-hidden block object-cover object-center shrink-0 bg-slate-200 dark:bg-slate-800`}
    />
  );
};

export const ImageLightboxModal: React.FC<{
  src: string | null;
  alt: string;
  onClose: () => void;
}> = ({ src, alt, onClose }) => {
  const safeSrc = src ? sanitizeMediaUrl(src) : '';

  useEffect(() => {
    if (!safeSrc) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [safeSrc, onClose]);

  if (!safeSrc) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={alt}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-4 end-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
      >
        <X className="w-5 h-5" />
      </button>
      <div
        className="max-w-5xl max-h-[88vh] flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={safeSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          className="max-w-full max-h-[88vh] w-auto h-auto object-contain rounded-2xl shadow-2xl"
        />
      </div>
    </div>
  );
};
