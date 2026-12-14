import React, { useId } from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 108 108"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="12" y1="6" x2="98" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="52%" stopColor="#059669" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="28" cy="20" r="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.42" />
          <stop offset="65%" stopColor="#10B981" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#047857" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-card`} x1="32" y1="24" x2="72" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D1FAE5" />
          <stop offset="100%" stopColor="#6EE7B7" />
        </linearGradient>
        <linearGradient id={`${uid}-wallet`} x1="28" y1="38" x2="78" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-clasp`} x1="58" y1="50" x2="82" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#065F46" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="63" y1="54" x2="70" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="108" height="108" rx="26" fill={`url(#${uid}-bg)`} />
      <rect x="0" y="0" width="108" height="108" rx="26" fill={`url(#${uid}-glow)`} />
      <rect x="27" y="42" width="54" height="37" rx="10" fill="#022C22" fillOpacity="0.24" />
      <g transform="rotate(-7 52 44)">
        <rect x="31" y="27" width="42" height="25" rx="6" fill={`url(#${uid}-card)`} />
        <rect x="36" y="32" width="11" height="3.2" rx="1.6" fill="#059669" fillOpacity="0.35" />
      </g>
      <rect x="26" y="38" width="54" height="38" rx="10" fill={`url(#${uid}-wallet)`} />
      <path
        d="M62 50 H81 C82.657 50 84 51.343 84 53 V63 C84 64.657 82.657 66 81 66 H62 C57.582 66 54 62.418 54 58 C54 53.582 57.582 50 62 50 Z"
        fill={`url(#${uid}-clasp)`}
      />
      <circle cx="63.5" cy="58" r="3.6" fill={`url(#${uid}-gold)`} />
    </svg>
  );
};
