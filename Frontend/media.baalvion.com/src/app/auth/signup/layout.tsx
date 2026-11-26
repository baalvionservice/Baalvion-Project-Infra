import type { Metadata } from 'next';
import { generateMetadata } from '@/lib/seo';

export const metadata: Metadata = generateMetadata({
  title: 'Create Account | Baalvion Media',
  description: 'Create a Baalvion Media account as a creator or a brand.',
  path: '/auth/signup',
  noIndex: true,
});

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
