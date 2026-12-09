const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  users: 'M16 20v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M9 11a4 4 0 100-8 4 4 0 000 8M22 20v-1a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
  building: 'M4 21V5a2 2 0 012-2h8a2 2 0 012 2v16M16 9h2a2 2 0 012 2v10M2 21h20M8 7h4M8 11h4M8 15h4',
  megaphone: 'M3 10v4h3l9 5V5L6 10zM18 9a4 4 0 010 6M7 14l1 6h3l-1-5',
  support: 'M21 12a8 8 0 01-11.6 7.1L4 20l1.1-4.6A8 8 0 1121 12z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  file: 'M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  network: 'M12 8a3 3 0 100-6 3 3 0 000 6M5 22a3 3 0 100-6 3 3 0 000 6M19 22a3 3 0 100-6 3 3 0 000 6M10.5 7.5l-4 9M13.5 7.5l4 9M8 19h8',
  wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 7V6a2 2 0 012-2h11v3M17 14h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gift: 'M4 12v9h16v-9M2 8h20v4H2zM12 8v13M12 8S11 3 8 3a2.5 2.5 0 000 5M12 8s1-5 4-5a2.5 2.5 0 010 5',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 7v5l3 2',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4',
  folder: 'M3 6a1 1 0 011-1h5l2 3h9a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1z',
  key: 'M14.5 9.5a5 5 0 11-1.4-3.5M12 12l9-9M17 7l3 3',
  team: 'M12 11a4 4 0 100-8 4 4 0 000 8M4 21v-1a6 6 0 016-6h4a6 6 0 016 6v1',
  activity: 'M2 12h4l3-8 5 16 3-8h5',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14M21 21l-5-5',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  moon: 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  logout: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
  refresh: 'M20 11a8 8 0 10-2 6M20 4v7h-7',
  download: 'M12 3v12M7 11l5 5 5-5M4 21h16',
  plus: 'M12 5v14M5 12h14',
  check: 'M4 12l5 5L20 6',
  alert: 'M12 3l10 18H2zM12 10v4M12 17h.01',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.1 9a3 3 0 015.8 1c0 2-3 2.5-3 4.5M12 17.5h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 17 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
