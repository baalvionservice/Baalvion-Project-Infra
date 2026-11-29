import { LEGAL_ENTITY_NAME, CIN, OPERATING_ADDRESS } from '@baalvion/company';

export const SITE = {
  name: 'Baalvion AI',
  url: (process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3113').replace(/\/$/, ''),
  tagline: 'Your Imagination. Infinite Possibilities.',
  description: 'One powerful AI platform to create stunning images, cinematic videos, audio and 3D content.',
  legalName: LEGAL_ENTITY_NAME,
  cin: CIN,
  address: OPERATING_ADDRESS,
} as const;
