import { AuthPage } from '@/components/AuthPage';

export const metadata = { title: 'Sign in', description: 'Sign in on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default async function Screen({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthPage mode="signin" next={(await searchParams).next} />;
}
