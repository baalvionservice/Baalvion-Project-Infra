import { Page } from '@/components/Chrome';
import { Reset } from '@/components/AuthForms';

export const metadata = { title: 'Choose a new password', description: 'Choose a new password on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default function Screen() {
  return (
    <Page>
      <h1>Choose a new password</h1>
      <Reset />
    </Page>
  );
}
