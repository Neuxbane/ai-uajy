import React from 'react';

interface UajyLogoProps {
  className?: string;
  size?: number;
  showText?: boolean;
  textColor?: 'white' | 'dark';
}

export const UajyLogo: React.FC<UajyLogoProps> = ({
  className = '',
  size = 44,
  showText = false,
  textColor = 'white',
}) => {
  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      {/* UAJY Emblem SVG */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-sm transition-transform hover:scale-105 duration-200"
      >
        {/* Outer Circle with Gradient */}
        <defs>
          <linearGradient id="uajyBlueGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="50%" stopColor="#0369a1" />
            <stop offset="100%" stopColor="#075985" />
          </linearGradient>
          <linearGradient id="uajyGoldGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="60%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Base Circle */}
        <circle cx="50" cy="50" r="47" fill="url(#uajyBlueGrad)" stroke="#F59E0B" strokeWidth="3" />

        {/* Inner Golden Ring */}
        <circle cx="50" cy="50" r="41" fill="none" stroke="#FDE68A" strokeWidth="1" strokeDasharray="2,2" opacity="0.6" />

        {/* Sunburst Radiant Rays */}
        <g fill="url(#uajyGoldGrad)" opacity="0.95">
          {/* Fan rays rising from the book */}
          <path d="M50 48 L48 20 L52 20 Z" />
          <path d="M50 48 L41 22 L44 21 Z" />
          <path d="M50 48 L56 21 L59 22 Z" />
          <path d="M50 48 L35 26 L38 24 Z" />
          <path d="M50 48 L62 24 L65 26 Z" />
          <path d="M50 48 L30 32 L33 29 Z" />
          <path d="M50 48 L67 29 L70 32 Z" />
          <path d="M50 48 L27 39 L29 36 Z" />
          <path d="M50 48 L71 36 L73 39 Z" />
          <path d="M50 48 L26 47 L28 44 Z" />
          <path d="M50 48 L72 44 L74 47 Z" />
        </g>

        {/* Sacred Cross */}
        <path
          d="M48 18 H52 V32 H48 Z"
          fill="#FFFFFF"
          filter="url(#glow)"
        />
        <path
          d="M45 22 H55 V25 H45 Z"
          fill="#FFFFFF"
          filter="url(#glow)"
        />

        {/* Central Sun Disc */}
        <circle cx="50" cy="46" r="10" fill="#F59E0B" />
        <circle cx="50" cy="46" r="7" fill="#FEF08A" />

        {/* Open Book (Biblia / Knowledge) */}
        <path
          d="M26 64 C35 59, 44 60, 50 64 C56 60, 65 59, 74 64 L74 54 C65 49, 56 50, 50 54 C44 50, 35 49, 26 54 Z"
          fill="#FFFFFF"
          stroke="#075985"
          strokeWidth="1.2"
        />
        {/* Book Spine Center line */}
        <path d="M50 54 L50 64" stroke="#075985" strokeWidth="1.2" />

        {/* Book Page Lines */}
        <path d="M32 56 C38 53, 44 54, 48 56" stroke="#93C5FD" strokeWidth="0.8" />
        <path d="M32 59 C38 56, 44 57, 48 59" stroke="#93C5FD" strokeWidth="0.8" />
        <path d="M52 56 C56 54, 62 53, 68 56" stroke="#93C5FD" strokeWidth="0.8" />
        <path d="M52 59 C56 57, 62 56, 68 59" stroke="#93C5FD" strokeWidth="0.8" />

        {/* Lower Banner Ribbon */}
        <path
          d="M24 72 Q50 82 76 72 Q72 79 50 86 Q28 79 24 72 Z"
          fill="#F59E0B"
          stroke="#FEF3C7"
          strokeWidth="0.8"
        />
        {/* Stars on bottom */}
        <polygon points="50,75 51.5,79 55,79 52,81 53,84.5 50,82.5 47,84.5 48,81 45,79 48.5,79" fill="#FFFFFF" />
        <polygon points="40,74 41,77 44,77 41.5,78.5 42.5,81 40,79.5 37.5,81 38.5,78.5 36,77 39,77" fill="#FFFFFF" />
        <polygon points="60,74 61,77 64,77 61.5,78.5 62.5,81 60,79.5 57.5,81 58.5,78.5 56,77 59,77" fill="#FFFFFF" />
      </svg>

      {/* Typography */}
      {showText && (
        <div className="flex flex-col text-left leading-tight">
          <span
            className={`font-bold tracking-wider uppercase text-sm sm:text-[15px] font-sans ${
              textColor === 'white' ? 'text-white' : 'text-slate-900'
            }`}
          >
            Universitas Atma Jaya Yogyakarta
          </span>
          <span
            className={`italic text-[11px] font-serif tracking-wide ${
              textColor === 'white' ? 'text-blue-100/80' : 'text-slate-500'
            }`}
          >
            serviens in lumine veritatis
          </span>
        </div>
      )}
    </div>
  );
};
export default UajyLogo;
