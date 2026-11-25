import { NICHES, SERVICES } from './content';

export type MenuLink = [name: string, href: string];
export interface MenuColumn { title: string; links: MenuLink[] }
export interface Menu { name: string; columns: MenuColumn[] }

const inCategory = (...names: string[]): MenuLink[] =>
  SERVICES.filter((s) => names.includes(s.category)).map((s) => [s.name, `/marketplace/${s.slug}`]);

export const MENUS: Menu[] = [
  {
    name: 'For creators',
    columns: [
      { title: 'Grow', links: inCategory('Channel growth', 'Production') },
      { title: 'Protect', links: inCategory('Channel safety') },
      { title: 'Earn', links: inCategory('More ways to earn', 'Earnings', 'Music') },
      { title: 'Reach and tools', links: inCategory('Translation', 'AI tools') },
      { title: 'Niches', links: NICHES.map((n) => [n.name, `/niches/${n.slug}`]) },
    ],
  },
  {
    name: 'For businesses',
    columns: [
      {
        title: 'Work with creators',
        links: [
          ['Brands overview', '/brands'],
          ['Brand dashboard', '/brand-hub'],
          ['Creator campaigns', '/marketplace/influencer-campaigns'],
          ['Services for brands', '/marketplace?for=brands'],
          ['Brand sign up', '/auth/signup/brand'],
        ],
      },
    ],
  },
  {
    name: 'Company',
    columns: [
      { title: 'Baalvion Media', links: [['About', '/about'], ['Contact', '/contact'], ['Membership', '/membership'], ['Creator dashboard', '/studio'], ['Support', '/help-desk'], ['Status', '/status']] },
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
