import type { Metadata } from 'next';
import { generateMetadata } from '@/lib/seo';

export const metadata: Metadata = generateMetadata({
  title: 'Sign In | Baalvion Media',
  description: 'Sign in to your Baalvion Media account to open your creator or brand dashboard.',
  path: '/auth/login',
  noIndex: true,
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
