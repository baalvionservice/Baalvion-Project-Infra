import { Page } from '@/components/Chrome';
import { Login } from '@/components/AuthForms';

export const metadata = { title: 'Sign in', description: 'Sign in on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default function Screen() {
  return (
    <Page>
      <h1>Sign in</h1>
      <Login />
    </Page>
  );
}
