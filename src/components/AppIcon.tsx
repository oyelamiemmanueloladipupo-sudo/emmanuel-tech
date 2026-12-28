import { useState } from 'react';
import { ICON_COLORS } from '../lib/assets';

interface AppIconProps {
  name: string;
  iconType: 'preset' | 'url';
  iconPreset: string;
  iconColor: string;
  iconUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 'w-10 h-10 rounded-xl',
  md: 'w-14 h-14 rounded-2xl',
  lg: 'w-16 h-16 rounded-2xl',
  xl: 'w-24 h-24 rounded-3xl',
} as const;

const GLYPH_MAP = {
  sm: 'w-5 h-5',
  md: 'w-7 h-7',
  lg: 'w-8 h-8',
  xl: 'w-12 h-12',
} as const;

function PresetGlyph({ preset, fg, accent, className }: { preset: string; fg: string; accent: string; className: string }) {
  switch (preset) {
    case 'compass':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12" stroke={accent} strokeWidth="2.4" />
          <polygon points="16,7 20,16 16,25 12,16" fill={fg} />
          <circle cx="16" cy="16" r="2.2" fill={accent} />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="13" width="3.5" height="6" rx="1.75" fill={accent} />
          <rect x="10.2" y="8" width="3.5" height="16" rx="1.75" fill={fg} />
          <rect x="16.4" y="5" width="3.5" height="22" rx="1.75" fill={fg} />
          <rect x="22.6" y="10" width="3.5" height="12" rx="1.75" fill={accent} />
        </svg>
      );
    case 'layers':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 5L28 11.5L16 18L4 11.5L16 5Z" fill={fg} />
          <path d="M6 17.5L16 23L26 17.5" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 23L16 27.5L24 23" stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
        </svg>
      );
    case 'gamepad':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="10" width="24" height="13" rx="6.5" fill={fg} />
          <path d="M10.5 13.5V19.5M7.5 16.5H13.5" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="20.5" cy="14.8" r="1.7" fill={accent} />
          <circle cx="23.5" cy="17.8" r="1.7" fill={accent} />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 4L26 8V15.5C26 21.8 21.7 26.6 16 28.5C10.3 26.6 6 21.8 6 15.5V8L16 4Z" fill={fg} />
          <path d="M11.8 16.3L14.8 19.3L20.5 13.2" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M5 8C5 6.9 5.9 6 7 6H14.5C15.3 6 16 6.7 16 7.5V25C16 25 13.5 23.5 7 23.5C5.9 23.5 5 22.6 5 21.5V8Z" fill={fg} />
          <path d="M27 8C27 6.9 26.1 6 25 6H17.5C16.7 6 16 6.7 16 7.5V25C16 25 18.5 23.5 25 23.5C26.1 23.5 27 22.6 27 21.5V8Z" fill={accent} />
        </svg>
      );
    case 'grid':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="5" width="9.5" height="9.5" rx="2.5" fill={fg} />
          <rect x="17.5" y="5" width="9.5" height="9.5" rx="2.5" fill={accent} />
          <rect x="5" y="17.5" width="9.5" height="9.5" rx="2.5" fill={accent} />
          <rect x="17.5" y="17.5" width="9.5" height="9.5" rx="2.5" fill={fg} />
        </svg>
      );
    case 'rocket':
    default:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 4C21.5 8 23.5 14 23 20.5L16 17.5L9 20.5C8.5 14 10.5 8 16 4Z" fill={fg} />
          <circle cx="16" cy="12.5" r="2.6" fill={accent} />
          <path d="M12.5 21.5L16 28L19.5 21.5" fill={accent} />
        </svg>
      );
  }
}

export function AppIcon({ name, iconType, iconPreset, iconColor, iconUrl, size = 'md' }: AppIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const palette = ICON_COLORS.find((c) => c.id === iconColor) ?? ICON_COLORS[0];

  if (iconType === 'url' && iconUrl && !imgFailed) {
    return (
      <div className={`${SIZE_MAP[size]} shrink-0 overflow-hidden bg-slate-100 border border-slate-200/80`}>
        <img
          src={iconUrl}
          alt={`${name} app icon`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} ${palette.bg} shrink-0 flex items-center justify-center shadow-xs`}
      aria-label={`${name} icon`}
    >
      <PresetGlyph
        preset={iconPreset}
        fg={palette.fg}
        accent={palette.accent}
        className={GLYPH_MAP[size]}
      />
    </div>
  );
}
