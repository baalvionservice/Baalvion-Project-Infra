import type { Metadata } from 'next';
import AdminPortal from './Portal';

export const metadata: Metadata = { title: 'Administration', robots: { index: false, follow: false } };
export default function Screen() { return <AdminPortal />; }
