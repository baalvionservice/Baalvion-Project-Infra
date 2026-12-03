import type { Metadata } from 'next';
import { AuthForm } from '@/components/AuthForm';

export const metadata: Metadata = { title: 'Log in', robots: { index: false, follow: false } };

export default function Login() {
  return <div className="wrap section" style={{ display: 'grid', placeItems: 'start center' }}><AuthForm mode="login" /></div>;
}
