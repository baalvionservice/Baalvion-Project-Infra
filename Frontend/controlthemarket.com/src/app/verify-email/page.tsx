import { Page } from '@/components/Chrome';
import { Verify } from '@/components/AuthForms';

export const metadata = { title: 'Verify your email', description: 'Verify your email on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default function Screen() {
  return (
    <Page>
      <h1>Verify your email</h1>
      <Verify />
    </Page>
  );
}
