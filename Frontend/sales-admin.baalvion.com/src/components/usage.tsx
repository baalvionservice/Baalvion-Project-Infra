import { formatDate, formatMoney } from '@/lib/text';
import type { AccountUsage } from '@/lib/types';

export function UsageFacts({ usage }: { usage: AccountUsage }) {
  const facts: [string, string][] = [
    ['Plan', `${usage.planName} · ${formatMoney(usage.currency!, usage.price!)} ${usage.billing === 'yearly' ? 'a year' : 'once'}`],
    ['Covers', usage.endsOn ? `${formatDate(usage.startsOn!)} until ${formatDate(usage.endsOn)}` : `From ${formatDate(usage.startsOn!)}, with no end`],
    ['Received', formatMoney(usage.currency!, usage.paid)],
    ['Minutes this plan year', `${usage.minutesUsed.toLocaleString('en-GB')} used of ${usage.minutesIncluded!.toLocaleString('en-GB')} included`],
  ];
  if (usage.extraMinutes) {
    facts.push(['Extra minutes', usage.extraValue ? `${usage.extraMinutes}, worth ${formatMoney(usage.currency!, usage.extraValue)}` : `${usage.extraMinutes}, price not yet set`]);
  }
  if (usage.unmeasuredCalls) facts.push(['Calls without a length', `${usage.unmeasuredCalls}, not counted`]);

  return (
    <dl className="grid gap-x-6 gap-y-2 p-5 sm:grid-cols-[12rem_1fr]">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted">{term}</dt>
          <dd className="text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
