import Link from 'next/link';
import type { Customer, SalesOptions } from '@/lib/types';
import { STEP_LABEL, stepOf, whenLabel } from './pipeline';

export const nameOf = (list: { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

/** One line a salesperson can tap with a thumb. */
export function BusinessRow({ customer, options, note, action = 'Open' }: { customer: Customer; options: SalesOptions; note?: string; action?: string }) {
  return (
    <li>
      <Link href={`/sales/businesses/${customer.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-ground/60">
        <span className="min-w-0">
          <span className="name block break-words">{customer.businessName}</span>
          <span className="block text-[12.5px] text-muted">{nameOf(options.industries, customer.industry)} · {customer.area} · {customer.contactName}</span>
          <span className="block text-[12.5px] font-medium text-warn">{note ?? (customer.nextVisitAt && customer.status !== 'joined' ? `Next visit ${whenLabel(customer.nextVisitAt)}` : '')}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[12.5px] text-muted">{STEP_LABEL[stepOf(customer)]}</span>
          <span className="block text-[13px] font-semibold text-accent">{action}</span>
        </span>
      </Link>
    </li>
  );
}
