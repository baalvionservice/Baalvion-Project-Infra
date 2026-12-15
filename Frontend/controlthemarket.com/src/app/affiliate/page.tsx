import type { Metadata } from 'next';
import AffiliatePortal from './Portal';

export const metadata: Metadata = { title: 'Affiliate dashboard', robots: { index: false, follow: false } };
export default function Screen() { return <AffiliatePortal />; }
