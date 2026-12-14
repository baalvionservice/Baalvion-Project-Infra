import type { Metadata } from 'next';
import CreatorPortal from './Portal';

export const metadata: Metadata = { title: 'Creator portal', robots: { index: false, follow: false } };
export default function Screen() { return <CreatorPortal />; }
