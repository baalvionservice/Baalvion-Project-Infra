import { Page } from '@/components/Chrome';
import { Forgot } from '@/components/AuthForms';

export const metadata = { title: 'Reset your password', description: 'Reset your password on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default function Screen() {
  return (
    <Page>
      <h1>Reset your password</h1>
      <Forgot />
    </Page>
  );
}
