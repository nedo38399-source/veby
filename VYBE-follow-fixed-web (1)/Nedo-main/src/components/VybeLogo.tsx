import React from 'react';

export const VybeLogo: React.FC<{ size?: number; showWordmark?: boolean }> = ({
  size = 34,
  showWordmark = true,
}) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="vybeLogoGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#vybeLogoGrad)" />
        <path
          d="M18 20L30.5 44C31.1 45.2 32.9 45.2 33.5 44L46 20"
          stroke="#FFFFFF"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="46" cy="20" r="3.2" fill="#22D3EE" />
      </svg>
      {showWordmark && (
        <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
          VYBE
        </span>
      )}
    </div>
  );
};
