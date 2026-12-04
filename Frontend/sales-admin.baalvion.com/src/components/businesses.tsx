import { cx } from '@baalvion/design';
import Link from 'next/link';
import { Empty } from '@/components/ui';
import { formatDate, formatMoney } from '@/lib/text';
import type { AccountUsage } from '@/lib/types';

/** Share of the year's minutes used. Past 90% it is worth a conversation. */
export const usedShare = (a: AccountUsage) => (a.minutesIncluded ? a.minutesUsed / a.minutesIncluded : a.minutesUsed ? 1 : 0);

function Minutes({ a }: { a: AccountUsage }) {
  if (!a.subscriptionId) return <span className="text-muted">None included</span>;
  const share = usedShare(a);
  return (
    <>
      <span className="whitespace-nowrap">{a.minutesUsed.toLocaleString('en-GB')} of {a.minutesIncluded!.toLocaleString('en-GB')}</span>
      <span aria-hidden="true" className="mt-1.5 block h-[5px] w-32 overflow-hidden rounded-full bg-sand">
        <span className={cx('block h-full rounded-full', share >= 0.9 ? 'bg-gold' : 'bg-accent')} style={{ width: `${Math.min(share, 1) * 100}%` }} />
      </span>
    </>
  );
}

function Standing({ a }: { a: AccountUsage }) {
  if (!a.subscriptionId) return <span className="font-medium text-warn">No plan</span>;
  if (a.endingSoon) return <span className="font-medium text-warn">Ends {formatDate(a.endsOn!)}</span>;
  return <span className="whitespace-nowrap">{a.endsOn ? `Until ${formatDate(a.endsOn)}` : 'Permanent'}</span>;
}

export function BusinessTable({ accounts, empty }: { accounts: AccountUsage[]; empty: string }) {
  if (!accounts.length) return <Empty>{empty}</Empty>;
  return (
    <div className="relative overflow-x-auto">
      <table className="sheet">
        <thead><tr><th>Business</th><th>Plan runs</th><th>Minutes this plan year</th><th>Paid</th></tr></thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.id}>
              <td>
                <Link href={`/businesses/${a.id}`} className="name hover:text-accent hover:underline">{a.name}</Link>
                <span className="block text-[12.5px] text-muted">{a.planName ?? 'Not on a plan'}</span>
              </td>
              <td><Standing a={a} /></td>
              <td><Minutes a={a} /></td>
              <td className="whitespace-nowrap">{a.subscriptionId ? <>{formatMoney(a.currency!, a.paid)}<span className="block text-[12.5px] text-muted">of {formatMoney(a.currency!, a.price!)}</span></> : <span className="text-muted">Nothing due</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
