import { Page } from '@/components/Chrome';
import { Register } from '@/components/AuthForms';

export const metadata = { title: 'Create your account', description: 'Create your account on Control The Market.', robots: { index: false }, referrer: 'no-referrer' as const };

export default function Screen() {
  return (
    <Page>
      <h1>Create your account</h1>
      <Register />
    </Page>
  );
}
