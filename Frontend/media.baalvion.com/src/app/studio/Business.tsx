'use client';

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { action, apiMessage, card, downloadCsv, field, money, words } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';
import { formatWhen } from '@/components/media/locale';
import { minorToPlain } from '@/components/media/currencies';

type Row = Record<string, any> & { id: number };

const downloadStatement = (rows: Row[]) =>
  downloadCsv('baalvion-media-statement.csv', [
    ['Reference', 'Source', 'Currency', 'Gross', 'Commission', 'Net', 'Paid'],
    ...rows.map((e) => [e.reference, e.source, e.currency, minorToPlain(e.gross_minor, e.currency), minorToPlain(e.commission_minor, e.currency), minorToPlain(e.net_minor, e.currency), e.paid ? 'yes' : 'no']),
  ]);

function Section({ title, path, empty, children }: { title: string; path: string; empty: string; children: (rows: Row[], run: (request: () => Promise<unknown>) => Promise<boolean>) => ReactNode }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');

  const run = useCallback(
    async (request?: () => Promise<unknown>) => {
      try {
        await request?.();
        setRows((await baalvion.get(`/media/creator/${path}`)).data.data);
        setError('');
        return true;
      } catch (err) {
        setError(apiMessage(err));
        return false;
      }
    },
    [path],
  );

  useEffect(() => {
    run();
  }, [run]);

  return (
    <section className={card}>
      <h2 className="text-2xl">{title}</h2>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {rows?.length === 0 && <p className="mt-2 text-slate-600">{empty}</p>}
      {rows && children(rows, run)}
    </section>
  );
}

const submitTo = (run: (request: () => Promise<unknown>) => Promise<boolean>, path: string) => async (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (await run(() => baalvion.post(`/media/creator/${path}`, Object.fromEntries(new FormData(form))))) form.reset();
};

const select = (name: string, label: string, options: string[]) => (
  <select name={name} aria-label={label} className={field}>
    {options.map((o) => <option key={o} value={o}>{words(o)}</option>)}
  </select>
);

type ChannelStats = Record<string, { subscribers: number | null; views: number; videos: number }>;

export function Channels() {
  const [stats, setStats] = useState<ChannelStats>({});

  useEffect(() => {
    baalvion.get('/media/creator/channel-stats').then((res) => setStats(res.data.data.stats), () => undefined);
  }, []);

  return (
      <Section title="Your channels" path="channels" empty="Add your channel so we can check it is yours.">
        {(rows, run) => (
          <>
            <ul className="mt-3 divide-y text-sm">
              {rows.map((c) => (
                <li key={c.id} className="py-3">
                  <b>{words(c.platform)}</b> · <span className="break-all">{c.url}</span>
                  <p>{c.verified_at ? `Ownership verified · network: ${words(c.network_status)}` : <>To prove it is yours, put <code className="rounded bg-slate-100 px-1">{c.verification_code}</code> in the channel description, then wait for our check.</>}</p>
                  {stats[c.external_id] && (
                    <p className="text-slate-600">
                      {stats[c.external_id].subscribers === null ? 'Subscribers hidden' : `${stats[c.external_id].subscribers!.toLocaleString()} subscribers`} ·{' '}
                      {stats[c.external_id].views.toLocaleString()} views · {stats[c.external_id].videos.toLocaleString()} videos (public figures from YouTube)
                    </p>
                  )}
                  {c.revenue_share_bps > 0 && <p>Agreed share to Baalvion Media: {c.revenue_share_bps / 100}%</p>}
                </li>
              ))}
            </ul>
            <form onSubmit={submitTo(run, 'channels')} className="mt-4 grid gap-2 sm:grid-cols-3">
              <p className="text-sm text-slate-500 sm:col-span-3">For YouTube, use the channel ID that starts with “UC” (YouTube Studio → Settings → Channel → Advanced).</p>
              {select('platform', 'Platform', ['youtube', 'instagram', 'tiktok', 'other'])}
              <input name="external_id" required minLength={2} aria-label="Channel ID" placeholder="Channel ID or handle" className={field} />
              <input name="url" type="url" required aria-label="Channel link" placeholder="https://" className={field} />
              <button className={`${action} sm:col-span-3`}>Add channel</button>
            </form>
          </>
        )}
      </Section>
  );
}

export function Agreements() {
  return (
      <Section title="Agreements" path="contracts" empty="No agreements to read.">
        {(rows, run) => (
          <ul className="mt-3 divide-y text-sm">
            {rows.map((c) => (
              <li key={c.id} className="py-3">
                <b>{c.title}</b> · {words(c.status)}
                <details className="mt-1">
                  <summary className="cursor-pointer font-semibold">Read</summary>
                  <p className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3">{c.body}</p>
                </details>
                {c.status === 'sent' && (
                  <form
                    className="mt-2 flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      const answer = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
                      run(() => baalvion.patch(`/media/creator/contracts/${c.id}`, { status: answer.value, name: data.get('name'), content_hash: c.content_hash }));
                    }}
                  >
                    <input name="name" required minLength={2} aria-label="Type your full name" placeholder="Type your full name" className="rounded-lg border px-3 py-2" />
                    <button value="accepted" className="rounded-lg bg-slate-950 px-4 py-2 font-bold text-white">I have read it and accept</button>
                    <button value="declined" className="font-semibold underline">Decline</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
  );
}

interface Totals { currency: string; entries: number; earned_minor: number; paid_minor: number; waiting_minor: number }

/** Totals for every entry ever recorded, one line per currency: amounts in different currencies are never added together. */
function EarningTotals() {
  const [totals, setTotals] = useState<Totals[] | null>(null);
  useEffect(() => {
    baalvion.get('/media/creator/earnings/summary').then((res) => setTotals(res.data.data), () => setTotals([]));
  }, []);
  if (!totals?.length) return null;
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      {totals.map((t) => (
        <div key={t.currency} className="contents">
          <p className="border border-slate-200 p-4"><span className="block text-xs uppercase tracking-wide text-slate-500">Earned · {t.currency}</span><span className="text-2xl font-bold">{money(t.earned_minor, t.currency)}</span></p>
          <p className="border border-slate-200 p-4"><span className="block text-xs uppercase tracking-wide text-slate-500">Paid to you</span><span className="text-2xl font-bold">{money(t.paid_minor, t.currency)}</span></p>
          <p className="border border-slate-200 p-4"><span className="block text-xs uppercase tracking-wide text-slate-500">Waiting for payout</span><span className="text-2xl font-bold">{money(t.waiting_minor, t.currency)}</span></p>
        </div>
      ))}
    </div>
  );
}

export function Earnings({ timeZone }: { timeZone?: string | null }) {
  return (
      <Section title="Earnings" path="earnings" empty="Nothing recorded yet.">
        {(rows) => (
          <>
          <EarningTotals />
          {rows.length > 0 && <button type="button" className="mt-4 font-semibold text-primary underline" onClick={() => downloadStatement(rows)}>Download statement (CSV)</button>}
          <ul className="mt-3 divide-y text-sm">
            {rows.map((e) => (
              <li key={e.id} className="py-2">
                {e.reference}: {money(e.net_minor, e.currency)} <span className="text-slate-500">(gross {money(e.gross_minor, e.currency)}, commission {money(e.commission_minor, e.currency)}) · {e.paid ? 'paid' : 'not paid yet'}{e.created_at ? ` · ${formatWhen(e.created_at, timeZone)}` : ''}</span>
              </li>
            ))}
          </ul>
          {rows.length >= 500 && <p className="mt-2 text-slate-500">Showing the latest 500 entries. The totals above cover everything recorded; ask support for a full statement.</p>}
          </>
        )}
      </Section>
  );
}

export function Cases() {
  return (
      <Section title="Copyright and monetisation help" path="cases" empty="No cases.">
        {(rows, run) => (
          <>
            <ul className="mt-3 divide-y text-sm">
              {rows.map((c) => <li key={c.id} className="py-2">#{c.id} {words(c.kind)}: {words(c.status)} <span className="break-all text-slate-500">{c.content_url}</span></li>)}
            </ul>
            <form onSubmit={submitTo(run, 'cases')} className="mt-3 space-y-2">
              {select('kind', 'What happened', ['claim_received', 'strike_received', 'my_work_copied', 'monetisation', 'claim_release', 'allowlist', 'leave_network'])}
              <input name="content_url" type="url" required aria-label="Link to the video or post" placeholder="https:// link to the video" className={field} />
              <textarea name="description" required minLength={10} rows={3} aria-label="Describe it" placeholder="Describe what happened" className={field} />
              <label className="block text-sm">Deadline shown by the platform, if any<input name="deadline" type="date" className={field} /></label>
              <button className={action}>Open a case</button>
            </form>
          </>
        )}
      </Section>
  );
}

export function Assets() {
  return (
      <Section title="Your rights records" path="assets" empty="Record work you own, with evidence.">
        {(rows, run) => (
          <>
            <ul className="mt-3 divide-y text-sm">
              {rows.map((a) => <li key={a.id} className="py-2">{a.title} ({words(a.kind)}): {words(a.status)}</li>)}
            </ul>
            <form onSubmit={submitTo(run, 'assets')} className="mt-3 space-y-2">
              <input name="title" required minLength={2} aria-label="Title of the work" placeholder="Title of the work" className={field} />
              {select('kind', 'Kind', ['video', 'music', 'image', 'brand', 'other'])}
              <input name="reference_url" type="url" required aria-label="Where it was first published" placeholder="https:// where it was first published" className={field} />
              <textarea name="ownership_note" required minLength={10} rows={2} aria-label="Why it is yours" placeholder="Why it is yours, and any licence you hold" className={field} />
              <button className={action}>Add record</button>
            </form>
          </>
        )}
      </Section>
  );
}
