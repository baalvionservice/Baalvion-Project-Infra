import type { ReactNode } from 'react';

// A small set of line icons, drawn once. Decorative by default; pass a label to make one announced.
const PATHS: Record<string, ReactNode> = {
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  pen: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
  file: <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v4h4M9 13h6M9 17h6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c.8-4.2 3.8-6.2 7.5-6.2s6.7 2 7.5 6.2" /></>,
  play: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3V9Z" /></>,
  star: <path d="m12 4 2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8L12 4Z" />,
  swap: <path d="M4 8h14l-3-3M20 16H6l3 3" />,
  image: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m5 18 5-5 3 3 3-3 3 3" /></>,
  spark: <path d="M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7ZM19 16v5M16.5 18.5h5" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  hash: <><path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.4 4 5.6 4 9s-1.4 6.6-4 9c-2.6-2.4-4-5.6-4-9s1.4-6.6 4-9Z" /></>,
  sprout: <><path d="M12 21v-9" /><path d="M12 12C12 8 9 6 5 6c0 4 2 6 7 6Z" /><path d="M12 14c0-3.5 2.6-5.5 7-5.5 0 3.8-2.4 5.5-7 5.5Z" /></>,
  trend: <><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  map: <><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" /><path d="M9 4v13.5M15 6.5V20" /></>,
  shield: <><path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  alert: <><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17.5v.01" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><path d="M16 4.6A3.5 3.5 0 0 1 16 11.4M18.5 14.8c1.7.8 2.7 2.4 3 5.2" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></>,
};

export function Icon({ name, size = 20, label }: { name: keyof typeof PATHS; size?: number; label?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

export function LogoMark() {
  return (
    <span className="logo-mark" aria-hidden="true">
      <svg width="24" height="24" viewBox="14 14 100 100" fill="none"><rect x="35" y="21" width="16" height="85" rx="8" fill="#fff" /><circle cx="75" cy="78" r="21" stroke="#fff" strokeWidth="15" /><rect x="43" y="62" width="14" height="32" fill="#fff" /><circle cx="75" cy="78" r="13.5" fill="#d8404c" /></svg>
    </span>
  );
}

/** The line icon for a menu area or a page. Anything not listed gets the chart. */
const MENU: Record<string, string> = {
  seo: 'search', create: 'pen', grow: 'briefcase', reports: 'file', apps: 'grid', account: 'user',
  '/projects': 'users', '/dashboard': 'grid', '/audit': 'check', '/rank': 'trend', '/channels': 'play', '/outliers': 'spark', '/compare': 'swap', '/top-videos': 'star', '/gap': 'hash',
  '/explore': 'search', '/shorts': 'play', '/long-form': 'play', '/hidden': 'sprout', '/micro-niches': 'hash', '/publishing-time': 'clock', '/trending': 'trend', '/tracking': 'chart', '/strategy': 'map', '/account': 'star',
  '/seo-check': 'check', '/analyzer': 'image', '/thumbnails': 'image', '/clips': 'play', '/ai': 'spark', '/workspace': 'pen', '/protect': 'shield', '/business': 'briefcase',
  '/reports': 'file', '/reports#templates': 'copy', '/apps': 'grid', '/extension': 'link', '/plan': 'briefcase', '/help': 'users', '/not-available': 'alert',
};
export const MenuIcon = ({ of, size = 18 }: { of: string; size?: number }) => <Icon name={MENU[of] ?? 'chart'} size={size} />;
