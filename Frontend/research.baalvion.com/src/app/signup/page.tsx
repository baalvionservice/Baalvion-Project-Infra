import type { Metadata } from 'next';
import { AuthForm } from '@/components/AuthForm';

export const metadata: Metadata = { title: 'Create a free account', robots: { index: false, follow: false } };

export default function Signup() {
  return <div className="wrap section" style={{ display: 'grid', placeItems: 'start center' }}><AuthForm mode="signup" /></div>;
}
