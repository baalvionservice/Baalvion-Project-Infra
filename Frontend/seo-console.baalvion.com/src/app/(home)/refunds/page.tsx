import { Legal } from '@/components/legal';
import { meta } from '@/lib/site';

export const metadata = meta('/refunds', 'Refund rule', 'When a payment is returned: full refund within 7 days of your first purchase, and what happens to double charges or failed upgrades.');

export default function RefundsPage() {
  return <Legal path="/refunds" title="Refund rule" sections={[
    ['First purchase', ['If you ask within 7 days of your first paid purchase, we return the full amount and the paid time ends.']],
    ['Later purchases', ['Later purchases and renewals are not refunded, except where the law requires it.']],
    ['If we charged wrongly', ['A payment taken twice, or taken without the plan starting, is returned in full.']],
    ['How to ask', ['Use the support button with the email of your account. Money goes back the way it came; your bank or provider decides how long it takes to arrive.']],
  ]} />;
}
