import { AuthPage } from '@/components/AuthPage';

export const metadata = { title: 'Create your account', description: 'Create your account on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default async function Screen({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthPage mode="register" next={(await searchParams).next} />;
}
