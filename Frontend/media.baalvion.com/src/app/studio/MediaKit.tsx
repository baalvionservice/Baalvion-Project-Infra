'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, card, field } from '@/components/media/dashboard';
import { DocumentUpload } from '@/components/media/DocumentUpload';
import { baalvion } from '@/lib/baalvion';
import { AGE_NAMES, GENDER_NAMES, RATE_NAMES, platformName, short, type Audience, type Commercial, type Platform } from '@/lib/media/kit';

interface Kit { platforms: Platform[]; audience: Audience; commercial: Commercial; phone: string | null; total_followers: number; updated_at: string | null; checked_at: string | null }
interface Answer { kit: Kit | null; options: { platforms: string[]; currencies: string[] } }

const NUMBERS = [
  ['followers', 'Followers or subscribers'], ['monthly_views', 'Views or reach in the last 30 days'], ['avg_views', 'Typical views per post'],
  ['avg_likes', 'Typical likes per post'], ['avg_comments', 'Typical comments per post'], ['posts_per_month', 'Posts per month'],
] as const;
type Row = Record<'platform' | 'url' | 'handle' | (typeof NUMBERS)[number][0], string>;
const emptyRow = (platform = 'youtube'): Row => ({ platform, url: '', handle: '', followers: '', monthly_views: '', avg_views: '', avg_likes: '', avg_comments: '', posts_per_month: '' });
const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const toRow = (p: Platform): Row => ({ ...emptyRow(p.platform), url: p.url, handle: text(p.handle), ...Object.fromEntries(NUMBERS.map(([k]) => [k, text(p[k])])) });

/** A whole number as people type it ("12,500"); null when empty, NaN when it is not a number. */
const whole = (v: string) => { const t = v.replace(/[,\s]/g, ''); return t === '' ? null : /^\d{1,10}$/.test(t) ? Number(t) : NaN; };
const percent = (v: string) => { const t = v.replace(/[%\s]/g, ''); return t === '' ? null : /^\d{1,3}(\.\d)?$/.test(t) ? Number(t) : NaN; };

export function MediaKit() {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [countries, setCountries] = useState(Array.from({ length: 3 }, () => ({ code: '', percent: '' })));
  const [languages, setLanguages] = useState('');
  const [ages, setAges] = useState<Record<string, string>>({});
  const [genders, setGenders] = useState<Record<string, string>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [currency, setCurrency] = useState('INR');
  const [brandWork, setBrandWork] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const fill = useCallback((data: Answer) => {
    setAnswer(data);
    const kit = data.kit;
    if (!kit) return;
    if (kit.platforms.length) setRows(kit.platforms.map(toRow));
    const listed = (kit.audience.countries ?? []).map((c) => ({ code: c.code, percent: String(c.percent) }));
    setCountries([...listed, ...Array.from({ length: Math.max(0, 3 - listed.length) }, () => ({ code: '', percent: '' }))]);
    setLanguages((kit.audience.languages ?? []).join(', '));
    setAges(Object.fromEntries(Object.entries(kit.audience.ages ?? {}).map(([k, v]) => [k, text(v)])));
    setGenders(Object.fromEntries(Object.entries(kit.audience.genders ?? {}).map(([k, v]) => [k, text(v)])));
    setRates(Object.fromEntries(RATE_NAMES.map(([k]) => [k, text(kit.commercial[k])])));
    setCurrency(kit.commercial.currency ?? 'INR');
    setBrandWork(kit.commercial.brand_work ?? '');
    setPhone(kit.phone ?? '');
  }, []);

  useEffect(() => {
    baalvion.get('/media-creators/me/kit').then((res) => fill(res.data.data), (err) => setMessage(apiMessage(err)));
  }, [fill]);

  const set = (i: number, key: keyof Row, value: string) => setRows((all) => all.map((row, j) => (j === i ? { ...row, [key]: value } : row)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const platforms = [];
    for (const row of rows) {
      const name = platformName(row.platform);
      if (!row.url.trim()) return setMessage(`Add the link to your ${name} profile, or remove it.`);
      const figures = Object.fromEntries(NUMBERS.map(([k]) => [k, whole(row[k])]));
      if (figures.followers === null) return setMessage(`Enter your follower count for ${name}.`);
      if (Object.values(figures).some((n) => Number.isNaN(n))) return setMessage(`Use whole numbers only for ${name}.`);
      const url = row.url.trim();
      platforms.push({ platform: row.platform, url: /^https?:\/\//i.test(url) ? url : `https://${url}`, handle: row.handle.trim() || null, ...figures });
    }
    const listed = countries.filter((c) => c.code.trim() || c.percent.trim()).map((c) => ({ code: c.code.trim(), percent: percent(c.percent) }));
    if (listed.some((c) => !/^[A-Za-z]{2}$/.test(c.code) || c.percent === null || Number.isNaN(c.percent))) return setMessage('For each audience country give its two-letter code and its share.');
    const split = (values: Record<string, string>, names: Record<string, string>) => Object.fromEntries(Object.keys(names).map((k) => [k, percent(values[k] ?? '')]));
    const audience = { countries: listed, languages: languages.split(',').map((l) => l.trim()).filter(Boolean).slice(0, 5), ages: split(ages, AGE_NAMES), genders: split(genders, GENDER_NAMES) };
    const commercial = { currency, brand_work: brandWork.trim() || null, ...Object.fromEntries(RATE_NAMES.map(([k]) => [k, whole(rates[k] ?? '')])) };
    if ([...Object.values(audience.ages), ...Object.values(audience.genders), ...RATE_NAMES.map(([k]) => whole(rates[k] ?? ''))].some((n) => Number.isNaN(n))) return setMessage('Use numbers only for audience shares and prices.');

    setBusy(true);
    setMessage('Saving…');
    try {
      const res = await baalvion.put('/media-creators/me/kit', { platforms, audience, commercial, phone: phone.trim() });
      fill(res.data.data);
      setMessage('Saved. Add screenshots of your insights below so our team can check the figures.');
    } catch (err) {
      setMessage(apiMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!answer) return <p role="status" className="text-slate-500">{message || 'Loading…'}</p>;
  const kit = answer.kit;
  const done = [
    ['Platforms', Boolean(kit?.platforms.length)],
    ['Performance', Boolean(kit?.platforms.some((p) => p.monthly_views != null || p.avg_likes != null))],
    ['Audience', Boolean(kit?.audience.countries?.length)],
    ['Prices', Boolean(kit && RATE_NAMES.some(([k]) => kit.commercial[k] != null))],
  ] as const;
  const small = 'block text-sm font-medium';

  return (
    <>
      <section className={card}>
        <h2 className="text-2xl">Your media kit</h2>
        <p className="mt-1 text-sm text-slate-600">This is what brands read before they invite you. The more complete it is, the easier you are to choose.</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div><dt className="text-sm text-slate-500">Total followers</dt><dd className="text-4xl font-extrabold">{short(kit?.total_followers ?? 0)}</dd></div>
          <div><dt className="text-sm text-slate-500">Platforms</dt><dd className="text-4xl font-extrabold">{kit?.platforms.length ?? 0}</dd></div>
          <div><dt className="text-sm text-slate-500">Figures</dt><dd className="mt-2 font-bold">{kit?.checked_at ? 'Checked by Baalvion' : kit?.updated_at ? 'Waiting to be checked' : 'Not filled in yet'}</dd></div>
        </dl>
        <ul className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="What is filled in">
          {done.map(([name, yes]) => <li key={name} className={`rounded-full border px-3 py-1 ${yes ? 'border-emerald-600 text-emerald-700' : 'border-slate-300 text-slate-500'}`}>{yes ? '✓' : '○'} {name}</li>)}
        </ul>
      </section>

      <form onSubmit={submit} noValidate className="space-y-10">
        <section className={card}>
          <h2 className="text-2xl">1. Your platforms and performance</h2>
          <p className="mt-1 text-sm text-slate-600">Add every platform where you have an audience. Brands see these as your own figures until our team checks them against your screenshots.</p>
          {rows.map((row, i) => (
            <fieldset key={i} className="mt-5 rounded-xl border border-slate-200 p-4">
              <legend className="px-2 font-bold">{platformName(row.platform)}</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={small}>Platform<select value={row.platform} onChange={(e) => set(i, 'platform', e.target.value)} className={field}>{answer.options.platforms.map((p) => <option key={p} value={p}>{platformName(p)}</option>)}</select></label>
                <label className={small}>Profile link<input value={row.url} onChange={(e) => set(i, 'url', e.target.value)} maxLength={300} placeholder="https://" className={field} /></label>
                <label className={small}>Handle<input value={row.handle} onChange={(e) => set(i, 'handle', e.target.value)} maxLength={80} placeholder="@yourname" className={field} /></label>
                {NUMBERS.map(([key, label]) => <label key={key} className={small}>{label}<input value={row[key]} onChange={(e) => set(i, key, e.target.value)} inputMode="numeric" maxLength={13} className={field} /></label>)}
              </div>
              {rows.length > 1 && <button type="button" className="mt-3 text-sm font-semibold underline" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove {platformName(row.platform)}</button>}
            </fieldset>
          ))}
          {rows.length < 15 && <button type="button" className="mt-4 rounded-full border border-slate-300 px-6 py-2.5 text-sm font-bold" onClick={() => setRows([...rows, emptyRow('instagram')])}>Add another platform</button>}
        </section>

        <section className={card}>
          <h2 className="text-2xl">2. Your audience</h2>
          <p className="mt-1 text-sm text-slate-600">Copy these from your platform insights. Leave anything you do not know empty.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {countries.map((c, i) => (
              <div key={i} className="grid grid-cols-2 gap-2">
                <label className={small}>Country {i + 1}<input value={c.code} onChange={(e) => setCountries(countries.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} maxLength={2} placeholder="IN" className={field} /></label>
                <label className={small}>Share %<input value={c.percent} onChange={(e) => setCountries(countries.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} inputMode="decimal" maxLength={5} className={field} /></label>
              </div>
            ))}
          </div>
          <label className={`${small} mt-3`}>Languages your audience speaks, separated by commas<input value={languages} onChange={(e) => setLanguages(e.target.value)} maxLength={150} placeholder="Hindi, English" className={field} /></label>
          <p className="mt-4 text-sm font-bold">Age (share %)</p>
          <div className="mt-1 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {Object.entries(AGE_NAMES).map(([k, name]) => <label key={k} className={small}>{name}<input value={ages[k] ?? ''} onChange={(e) => setAges({ ...ages, [k]: e.target.value })} inputMode="decimal" maxLength={5} className={field} /></label>)}
          </div>
          <p className="mt-4 text-sm font-bold">Gender (share %)</p>
          <div className="mt-1 grid grid-cols-3 gap-3">
            {Object.entries(GENDER_NAMES).map(([k, name]) => <label key={k} className={small}>{name}<input value={genders[k] ?? ''} onChange={(e) => setGenders({ ...genders, [k]: e.target.value })} inputMode="decimal" maxLength={5} className={field} /></label>)}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-2xl">3. Prices and past brand work</h2>
          <p className="mt-1 text-sm text-slate-600">Brands see these as your starting prices. The fee for each campaign is agreed in the invitation.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <label className={small}>Currency<select value={currency} onChange={(e) => setCurrency(e.target.value)} className={field}>{answer.options.currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
            {RATE_NAMES.map(([k, name]) => <label key={k} className={small}>{name}<input value={rates[k] ?? ''} onChange={(e) => setRates({ ...rates, [k]: e.target.value })} inputMode="numeric" maxLength={13} className={field} /></label>)}
          </div>
          <label className={`${small} mt-3`}>Brands you have worked with, and what you did<textarea value={brandWork} onChange={(e) => setBrandWork(e.target.value)} rows={3} maxLength={1000} className={field} /></label>
          <label className={`${small} mt-3`}>Phone with country code (only Baalvion sees this)<input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" maxLength={24} placeholder="+91 …" className={field} /></label>
        </section>

        <div>
          <button className={action} disabled={busy}>{busy ? 'Saving…' : 'Save media kit'}</button>
          <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>
        </div>
      </form>

      <DocumentUpload kinds={['insights']} title="4. Proof of your figures" note="Screenshots of your Instagram, YouTube or other insights. PNG, JPG or PDF up to 5 MB. Only Baalvion staff can open them." />
    </>
  );
}
