export interface Item {
  href: string;
  label: string;
  /** Which waiting count to show beside the item. */
  count?: 'approvals' | 'toCollect';
}

export interface Section {
  id: string;
  label: string;
  icon: string;
  groups: { title?: string; items: Item[] }[];
}

export const SECTIONS: Section[] = [
  { id: 'home', label: 'Home', icon: 'M3 11l9-7 9 7M5 10v10h14V10', groups: [{ items: [{ href: '/', label: 'Today' }] }] },
  {
    id: 'businesses', label: 'Businesses', icon: 'M4 20V6l8-3 8 3v14M9 20v-5h6v5M8 9h1M15 9h1',
    groups: [{ title: 'Customers', items: [{ href: '/businesses', label: 'All businesses' }, { href: '/businesses/health', label: 'Set-up and activity' }, { href: '/businesses/new', label: 'Add a business' }, { href: '/bookings', label: 'Bookings' }] }],
  },
  {
    id: 'money', label: 'Money', icon: 'M12 3v18M16.5 7c-1-1.3-2.6-2-4.5-2-2.4 0-4.2 1.3-4.2 3.3 0 4.6 9 2.6 9 7.2 0 2-1.9 3.5-4.7 3.5-2 0-3.8-.8-4.8-2.2',
    groups: [
      { title: 'Selling', items: [{ href: '/money', label: 'Still to collect', count: 'toCollect' }, { href: '/money/payments', label: 'Payments received' }, { href: '/money/plans', label: 'Plans' }] },
      { title: 'Cost', items: [{ href: '/money/costs', label: 'Call costs and prices' }] },
    ],
  },
  {
    id: 'team', label: 'Sales team', icon: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 11a3 3 0 100-6M17 14.7c2.4.5 4 2.5 4 5.3',
    groups: [{ items: [{ href: '/team', label: 'Salespeople' }, { href: '/team/visits', label: 'Businesses visited' }] }],
  },
  {
    id: 'calls', label: 'Calls', icon: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4c0 1-1 2-2 2C10 20.5 3.5 14 3 6c0-1 1-2 2-2z',
    groups: [{ items: [{ href: '/calls', label: 'Agent calling' }, { href: '/keys', label: 'Keys and switches' }] }],
  },
  {
    id: 'safety', label: 'Safety', icon: 'M12 3l8 3v6c0 4.5-3.2 7.7-8 9-4.8-1.3-8-4.5-8-9V6zM9 12l2 2 4-4',
    groups: [{ items: [{ href: '/safety', label: 'Calling approvals', count: 'approvals' }, { href: '/safety/do-not-contact', label: 'Do not contact' }] }],
  },
];

export const sectionFor = (path: string) =>
  SECTIONS.find((s) => s.id !== 'home' && s.groups.some((g) => g.items.some((i) => path === i.href || path.startsWith(`${i.href}/`)))) ?? SECTIONS[0]!;

/** The menu item a page belongs to: the longest address that starts it. */
export const itemFor = (section: Section, path: string) =>
  section.groups.flatMap((g) => g.items)
    .filter((i) => path === i.href || (i.href !== '/' && path.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
