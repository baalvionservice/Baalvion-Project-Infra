import { FEATURED_NICHES, NICHES, SERVICES } from './content';

export type MenuLink = [name: string, href: string];
export interface MenuColumn { title: string; links: MenuLink[] }
export interface Menu { name: string; columns: MenuColumn[] }

const inCategory = (...names: string[]): MenuLink[] =>
  SERVICES.filter((s) => names.includes(s.category)).map((s) => [s.name, `/marketplace/${s.slug}`]);

export const MENUS: Menu[] = [
  {
    name: 'For creators',
    columns: [
      { title: 'Grow', links: inCategory('Management', 'Channel growth', 'Production') },
      { title: 'Rights and security', links: inCategory('Rights and security') },
      { title: 'Monetisation', links: inCategory('Revenue diversification', 'Earnings', 'Music') },
      { title: 'Reach and tools', links: inCategory('Translation', 'AI tools') },
      {
        title: 'Niches',
        links: [...FEATURED_NICHES.slice(0, 8).map((n): MenuLink => [n.name, `/niches/${n.slug}`]), [`All ${NICHES.length} niches`, '/niches']],
      },
    ],
  },
  {
    name: 'For businesses',
    columns: [
      {
        title: 'Work with creators',
        links: [
          ['Catalog owners', '/business'],
          ['Brands overview', '/brands'],
          ['Brand dashboard', '/brand-hub'],
          ['Influencer campaigns', '/marketplace/influencer-campaigns'],
          ['Services for brands', '/solutions/brand-partnerships'],
          ['Brand sign up', '/auth/signup/brand'],
        ],
      },
    ],
  },
  {
    name: 'Company',
    columns: [
      { title: 'Baalvion Media', links: [['About', '/about'], ['How it works', '/how-it-works'], ['Standards', '/standards'], ['Contact', '/contact'], ['Membership', '/membership'], ['Creator dashboard', '/studio'], ['Support', '/help-desk']] },
      { title: 'Partner with us', links: inCategory('Partner programmes') },
      {
        title: 'Legal',
        links: [
          ['Privacy policy', '/legal/privacy'],
          ['Terms of use', '/legal/terms'],
          ['Cookie policy', '/legal/cookies'],
          ['Copyright complaints', '/legal/copyright'],
          ['Creator guidelines', '/legal/creator-guidelines'],
          ['Platform independence', '/legal/platforms'],
        ],
      },
    ],
  },
];
