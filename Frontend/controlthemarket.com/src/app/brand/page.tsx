import type { Metadata } from 'next';
import BrandPortal from './Portal';

export const metadata: Metadata = { title: 'Brand portal', robots: { index: false, follow: false } };
export default function Screen() { return <BrandPortal />; }
