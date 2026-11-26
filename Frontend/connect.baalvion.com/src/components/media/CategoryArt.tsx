import { useId } from 'react';
import type { Art } from '@/lib/media/content';

const shapes: Record<Art, React.ReactNode> = {
  growth: (
    <>
      <rect x="22" y="118" width="34" height="62" rx="10" />
      <rect x="68" y="92" width="34" height="88" rx="10" />
      <rect x="114" y="60" width="34" height="120" rx="10" />
      <path d="M24 84 L150 20 M150 20 h-38 M150 20 v36" fill="none" stroke="white" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  brands: (
    <>
      <circle cx="68" cy="108" r="56" />
      <circle cx="132" cy="108" r="56" />
      <path d="M100 40 l9 20 22 3 -16 15 4 22 -19 -11 -19 11 4 -22 -16 -15 22 -3z" fill="white" />
    </>
  ),
  production: (
    <>
      <rect x="24" y="52" width="152" height="112" rx="24" />
      <path d="M84 80 L132 108 L84 136 Z" fill="white" />
      <circle cx="150" cy="40" r="20" />
    </>
  ),
  translation: (
    <>
      <circle cx="104" cy="108" r="72" />
      <path d="M32 108 h144 M104 36 c-44 40 -44 104 0 144 M104 36 c44 40 44 104 0 144" fill="none" stroke="white" strokeWidth="7" />
    </>
  ),
  safety: (
    <>
      <path d="M66 96 V70 a36 36 0 0 1 72 0 v26" fill="none" stroke="white" strokeWidth="18" strokeLinecap="round" />
      <rect x="44" y="90" width="116" height="94" rx="26" />
      <circle cx="102" cy="130" r="14" fill="white" />
      <rect x="96" y="134" width="12" height="28" rx="6" fill="white" />
    </>
  ),
  music: (
    <>
      <path d="M84 150 V50 l80 -18 v96" fill="none" stroke="white" strokeWidth="16" strokeLinejoin="round" />
      <ellipse cx="62" cy="154" rx="34" ry="26" />
      <ellipse cx="142" cy="132" rx="34" ry="26" />
    </>
  ),
  income: (
    <>
      <circle cx="104" cy="108" r="72" />
      <path d="M104 68 v80 M64 108 h80" fill="none" stroke="white" strokeWidth="18" strokeLinecap="round" />
      <circle cx="170" cy="40" r="18" />
    </>
  ),
  ai: (
    <>
      <path d="M92 28 l18 54 54 18 -54 18 -18 54 -18 -54 -54 -18 54 -18z" />
      <path d="M156 124 l8 24 24 8 -24 8 -8 24 -8 -24 -24 -8 24 -8z" fill="white" />
    </>
  ),
  partners: (
    <>
      <path d="M58 140 L104 62 L150 140 Z" fill="none" stroke="white" strokeWidth="10" />
      <circle cx="104" cy="58" r="30" />
      <circle cx="54" cy="144" r="30" />
      <circle cx="154" cy="144" r="30" />
    </>
  ),
  earnings: (
    <>
      <ellipse cx="96" cy="160" rx="66" ry="22" />
      <ellipse cx="104" cy="130" rx="66" ry="22" />
      <ellipse cx="94" cy="100" rx="66" ry="22" />
      <circle cx="128" cy="62" r="40" />
      <circle cx="128" cy="62" r="22" fill="none" stroke="white" strokeWidth="7" />
    </>
  ),
};

export function CategoryArt({ art, className }: { art: Art; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.85" />
          <stop offset="1" stopColor="white" stopOpacity="0.12" />
        </linearGradient>
      </defs>
      <g fill={`url(#${id})`} stroke="white" strokeOpacity="0.35">{shapes[art]}</g>
    </svg>
  );
}
