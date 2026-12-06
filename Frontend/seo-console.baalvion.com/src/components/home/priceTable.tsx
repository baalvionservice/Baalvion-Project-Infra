'use client';

import Link from 'next/link';
import { useState } from 'react';
import { number } from '@/lib/text';
import type { Billing } from '@/lib/types';

type Plan = Billing['plans'][number];
const dollars = (cents: number) => (cents % 100 === 0 ? `$${number(cents / 100)}` : `$${(cents / 100).toFixed(2)}`);
const FOR: Record<string, string> = { free: 'Trying it on your own site', owner: 'Business owners with a few sites', agency: 'Agencies with client sites', agencyPro: 'Larger agencies' };

export function PriceTable({ plans }: { plans: Plan[] }) {
  const [year, setYear] = useState(false);
  const open = process.env.NEXT_PUBLIC_SIGNUP_OPEN === 'true';
  return (
    <div>
      <div className="mx-auto flex w-fit items-center rounded-full border border-line bg-white p-1" role="group" aria-label="Billing period">
        {[['Monthly', false], ['Yearly · 2 months free', true]].map(([label, on]) => (
          <button key={String(label)} type="button" aria-pressed={year === on} onClick={() => setYear(on as boolean)}
            className={`rounded-full px-5 py-2 text-[14px] font-medium transition ${year === on ? 'bg-accent text-white shadow-card' : 'text-body hover:text-ink'}`}>{label}</button>
        ))}
      </div>
      {!open && <p className="mt-5 text-center text-[14px] text-muted">Accounts and paid plans are opening soon. Until then the free check works without an account.</p>}
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const featured = p.key === 'agency';
          return (
            <section key={p.key} aria-label={p.label} className={`relative flex flex-col rounded-2xl border bg-white p-6 ${featured ? 'border-accent shadow-[0_20px_50px_-20px_rgba(29,99,235,0.45)] ring-1 ring-accent' : 'border-line'}`}>
              {featured && <p className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-0.5 text-[12px] font-semibold text-white">For agencies</p>}
              <h2 className="text-[19px] font-semibold text-ink">{p.label}</h2>
              <p className="mt-1 min-h-[48px] text-[14px] text-muted">{FOR[p.key] ?? ''}</p>
              <p className="mt-4 text-[42px] font-semibold leading-none tracking-tight text-ink">
                {p.prices ? dollars(year ? Math.round(p.prices.year / 12) : p.prices.month) : '$0'}<span className="text-[14px] font-normal text-muted"> / month</span>
              </p>
              <p className="mt-2 min-h-[20px] text-[13px] text-muted">{p.prices ? (year ? `${dollars(p.prices.year)} billed once a year` : `or ${dollars(p.prices.year)} for a year`) : 'No card needed'}</p>
              <Link href={open ? '/signup' : '/check'} className={`mt-5 rounded-lg px-4 py-3 text-center font-semibold ${featured ? 'bg-accent text-white hover:bg-deep' : 'border border-line text-ink hover:bg-ground'}`}>{open ? (p.prices ? `Choose ${p.label}` : 'Start free') : 'Try the free check'}</Link>
              <ul className="mt-6 space-y-2.5 border-t border-line pt-5 text-[14.5px] text-body">
                {[`${p.sites} website${p.sites === 1 ? '' : 's'}`, `${number(p.pages)} pages per audit`, `${number(p.auditsPerDay)} audits a day`, `${p.leadsPerMonth === null ? 'Unlimited' : number(p.leadsPerMonth)} enquiries a month`].map((t) => (
                  <li key={t} className="flex gap-2"><span aria-hidden="true" className="text-accent">✓</span>{t}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
