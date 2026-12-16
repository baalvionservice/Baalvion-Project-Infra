'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Ico } from '@/components/Mark';

export type PlanRow = {
  id: number; name: string; price_minor: number; currency: string; credits: number; bonus_credits: number;
  yearly_price_minor: number; yearly_credits: number;
};

const money = (minor: number, currency: string) => {
  const value = minor / 100;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
};
const count = (n: number) => n.toLocaleString('en-IN');

/** The monthly plans with a monthly / yearly switch. Yearly is twelve months paid at once, at a discount. */
export function PlanCards({ plans, creditsPerVersion, discount, included, children }: { plans: PlanRow[]; creditsPerVersion: number; discount: number; included: string[]; children?: React.ReactNode }) {
  const [yearly, setYearly] = useState(false);
  const middle = plans.length === 3 ? 1 : -1;
  return (
    <>
      {discount > 0 && (
        <div className="center-row">
          <div className="seg" role="group" aria-label="Billing period">
            <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
            <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly <span className="save">Save {discount}%</span></button>
          </div>
        </div>
      )}
      <div className="plans">
        {plans.map((p, i) => {
          const versions = Math.floor(p.credits / Math.max(1, creditsPerVersion));
          const perMonth = yearly ? Math.round(p.yearly_price_minor / 1200) * 100 : p.price_minor;
          return (
            <article className={`plan ${i === middle ? 'featured' : ''}`} key={p.id}>
              {i === middle && <span className="ribbon">Recommended</span>}
              <h2>{p.name}</h2>
              <p className="amount">
                {yearly && <s className="was">{money(p.price_minor, p.currency)}</s>}
                {money(perMonth, p.currency)}<small>per month</small>{yearly && <small className="billed">{money(p.yearly_price_minor, p.currency)} billed yearly</small>}
              </p>
              <p className="each">{money(Math.round(perMonth / Math.max(1, versions)), p.currency)} per video version</p>
              <Link href="/register?next=/brand" className={`btn big-btn ${i === middle ? 'primary' : ''}`}>Get {p.name}</Link>
              <p className="tiny">Cancel any time</p>
              <hr />
              <p className="credits"><strong>{count(yearly ? p.yearly_credits : p.credits)}</strong> credits{yearly ? ' for the year' : ''}</p>
              <p className="chip">{count(versions)} video versions a month</p>
              {yearly && <p className="welcome-bonus">All 12 months of credits added when you pay</p>}
              {p.bonus_credits > 0 && <p className="welcome-bonus">+ {count(p.bonus_credits)} bonus credits in your first month</p>}
              <ul>{included.slice(0, 4).map((x) => <li key={x}><Ico name="check" size={18} />{x}</li>)}</ul>
            </article>
          );
        })}
        {children}
      </div>
    </>
  );
}
