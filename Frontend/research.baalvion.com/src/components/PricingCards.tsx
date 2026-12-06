'use client';

import Link from 'next/link';
import { useState } from 'react';
import { plans } from '@/config/site';
import type { Offer } from '@/lib/api';
import { money, fmtNumber } from '@/lib/format';
import { currencyFor, perMonth, priceFor, yearlySaving, type Interval } from '@/lib/pricing';
import { CurrencyPick, useI18n } from './I18n';
import { Icon } from './Icon';
import { Waitlist } from './Waitlist';

/** The plans with their real prices: monthly or yearly, in the visitor's currency. `open` means payment is on. */
export function PricingCards({ live, open, rupees = false }: { live: Offer[]; open: boolean; rupees?: boolean }) {
  const { t, currency, closed } = useI18n();
  const [chosen, setChosen] = useState<Interval>('month');
  const currencies = [...new Set(live.flatMap((p) => p.prices.map((x) => x.currency)))].sort();
  const rows = live.map((p) => ({ plan: p, shown: currencyFor(p.prices, currency, closed) }));
  const has = (interval: Interval) => rows.some((r) => r.shown && priceFor(r.plan.prices, r.shown, interval));
  const both = has('month') && has('year');
  const interval: Interval = both ? chosen : has('year') ? 'year' : 'month';
  const best = Math.max(0, ...rows.map((r) => (r.shown ? yearlySaving(r.plan.prices, r.shown)?.percent ?? 0 : 0)));
  // The free plan costs nothing in any currency: show the zero in the one on screen.
  const zero = rows.find((r) => r.shown)?.shown;

  return (
    <>
      {live.length > 0 && (
        <div className="price-bar">
          {both && (
            <div className="seg" role="group" aria-label={t('pricing.period')}>
              <button type="button" aria-pressed={interval === 'month'} onClick={() => setChosen('month')}>{t('pricing.monthly')}</button>
              <button type="button" aria-pressed={interval === 'year'} onClick={() => setChosen('year')}>{t('pricing.yearly')}{best > 0 && <span className="save"> {t('pricing.saveUpTo', { n: fmtNumber(best) })}</span>}</button>
            </div>
          )}
          <CurrencyPick currencies={currencies} />
        </div>
      )}
      <div className={`grid ${live.length === 3 ? 'g4' : 'g3'}`} style={{ alignItems: 'stretch', marginTop: 30 }}>
        {(live.length ? plans.filter((p) => p.live) : plans).map((p) => (
          <div key={p.id} className={`card price-card${p.live && !live.some((x) => x.recommended) ? ' live' : ''}`}>
            {p.live && <span className="tag">{t('pricing.available')}</span>}
            <h2 style={{ marginTop: 0, fontSize: 24 }}>{p.name}</h2>
            <p style={{ marginTop: 6 }}>{p.blurb}</p>
            <div className="price">{p.price ? (zero ? money(0, zero) : p.price) : t('pricing.soon')}{p.price && <small>{t('pricing.forever')}</small>}</div>
            <ul className="checks">
              {p.features.map((f) => <li key={f}><Icon name="check" size={18} />{f}</li>)}
            </ul>
            {p.live ? (
              <Link href="/explore" className="btn btn-primary btn-lg">{t('pricing.start')}</Link>
            ) : (
              <Waitlist plan={p.id as 'creator' | 'agency'} label={`Join the ${p.name} list`} />
            )}
          </div>
        ))}
        {rows.map(({ plan: p, shown }) => {
          // A plan sold only one way is shown that way, and says so.
          const price = shown ? priceFor(p.prices, shown, interval) ?? priceFor(p.prices, shown, interval === 'year' ? 'month' : 'year') : null;
          const yearly = price?.interval === 'year';
          const saving = shown && yearly ? yearlySaving(p.prices, shown) : null;
          return (
            <div key={p.id} className={`card price-card${p.recommended ? ' live' : ''}`}>
              {p.recommended && <span className="tag">{t('pricing.recommended')}</span>}
              <h2 style={{ marginTop: 0, fontSize: 24 }}>{p.name}</h2>
              {price ? (
                <>
                  <div className="price">{money(yearly ? perMonth(price.amount_minor) : price.amount_minor, price.currency)}<small> / {t('pricing.month')}</small></div>
                  <p className="price-note">
                    {yearly ? t('pricing.billedYearly', { total: money(price.amount_minor, price.currency) }) : t('pricing.billedMonthly')}
                    {saving && <b className="save"> {t('pricing.saveYear', { amount: money(saving.amount, price.currency) })}</b>}
                  </p>
                  {currency && shown !== currency && <p className="note">{t('pricing.otherCurrency', { wanted: currency, shown: price.currency })}</p>}
                </>
              ) : <p className="note">{t('pricing.notInCountry')}</p>}
              <ul className="checks">
                <li><Icon name="check" size={18} />{t('pricing.saved', { n: fmtNumber(p.limits.saved) })}</li>
                <li><Icon name="check" size={18} />{t('pricing.tracked', { n: fmtNumber(p.limits.tracked) })}</li>
                <li><Icon name="check" size={18} />{t('pricing.ai', { n: fmtNumber(p.limits.aiCredits) })}</li>
                <li><Icon name="check" size={18} />{t('pricing.checks', { n: fmtNumber(p.limits.riskChecks) })}</li>
                {p.highlights.map((h) => <li key={h}><Icon name="check" size={18} />{h}</li>)}
              </ul>
              {open || (rupees && shown === 'INR') ? (
                <Link href="/plan" className={`btn btn-lg${p.recommended ? ' btn-primary' : ''}`}>{t('pricing.choose', { plan: p.name })}</Link>
              ) : (
                <Waitlist plan={(['creator', 'premium', 'agency'].includes(p.id) ? p.id : 'creator') as 'creator' | 'premium' | 'agency'} label={t('pricing.joinList')} />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
