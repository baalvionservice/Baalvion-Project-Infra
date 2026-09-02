import type { Metadata } from 'next';

/**
 * Private ownership surface — never indexed, never publicly cached.
 *
 * The pages beneath this are per-user and authenticated. A search result pointing at a claim
 * form for someone else's business is at best noise and at worst an invitation to try; and a
 * shared cache in front of them could serve one user's listing data to another.
 *
 * The metadata below is the durable half of that: robots.txt also disallows these paths, but a
 * noindex on the page itself keeps working if a crawler reaches them another way (a pasted
 * link, a referrer). Belt and braces, because this failure would be silent.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default function ManageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
