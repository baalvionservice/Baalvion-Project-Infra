'use client';

import { useEffect, useState } from 'react';
import { fetchData, type Me } from '@/lib/api';
import type { View } from '@/lib/nav';
import { Icon } from './ui/icons';
import { Alert, Badge, Empty, Loading, PageHeader, Segmented, title } from './ui/kit';

interface Month { period: string; gross_minor: number; ours_minor: number; creators_minor: number }
interface Money {
  currency: string;
  months: Month[];
  owed_minor: number;
  top_channels: { id: number; external_id: string; creator_name: string | null; gross_minor: number; ours_minor: number; share_bps: number; network_status: string | null; terms_accepted: boolean; platform: string | null }[];
  bank_check: { period: string; reported_minor: number; received_minor: number; difference_minor: number; covered: boolean } | null;
}
interface Network {
  money?: Money[];
  batches_to_approve?: number;
  channels?: { unverified: number; ready: number; invited: number; linked: number; terms_pending: number };
  cases?: { open: number; strikes: number; claims: number; overdue: number };
  new_applications?: number;
  creators_in_screening?: number;
}

const amount = (minor: number, currency: string, compact = false) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency, ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : {}) }).format(minor / 100);
const monthName = (period: string, long = false) =>
  new Date(`${period}-15T00:00:00`).toLocaleDateString(undefined, long ? { month: 'long', year: 'numeric' } : { month: 'short' });

/** Gross revenue per month, split into our share and the creators' share. */
function Revenue({ money }: { money: Money }) {
  const [asTable, setAsTable] = useState(false);
  const largest = Math.max(...money.months.map((m) => m.gross_minor), 1);
  const c = money.currency;
  return (
    <section className="block">
      <h3>Revenue by month · {c}</h3>
      <div className="chartkey">
        <span><i className="ours" /> Our share</span>
        <span><i className="theirs" /> Creators’ share</span>
        <button className="link" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show chart' : 'Show as table'}</button>
      </div>
      {asTable ? (
        <table>
          <thead><tr><th>Month</th><th className="num">Gross</th><th className="num">Our share</th><th className="num">Creators</th></tr></thead>
          <tbody>
            {money.months.map((m) => (
              <tr key={m.period}><td>{monthName(m.period, true)}</td><td className="num">{amount(m.gross_minor, c)}</td><td className="num">{amount(m.ours_minor, c)}</td><td className="num">{amount(m.creators_minor, c)}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="chart">
          {money.months.map((m) => (
            <div key={m.period} className="chartcol" title={`${monthName(m.period, true)}\nGross ${amount(m.gross_minor, c)}\nOur share ${amount(m.ours_minor, c)}\nCreators ${amount(m.creators_minor, c)}`}>
              <div className="bar">
                <b>{amount(m.gross_minor, c, true)}</b>
                <i className="theirs" style={{ height: `${(m.creators_minor / largest) * 11}rem` }} />
                <i className="ours" style={{ height: `${(m.ours_minor / largest) * 11}rem` }} />
              </div>
              <span>{monthName(m.period)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function NetworkHome({ me, open }: { me: Me; open: (view: View) => void }) {
  const [data, setData] = useState<Network | null>(null);
  const [error, setError] = useState('');
  const [currency, setCurrency] = useState('');

  useEffect(() => {
    fetchData<Network>('network/overview').then(setData, () => setError('Could not load the network figures.'));
  }, []);

  if (!data) return <><PageHeader title="Network overview" />{error ? <Alert>{error}</Alert> : <Loading />}</>;

  const money = data.money?.find((m) => m.currency === currency) ?? data.money?.[0];
  const latest = money?.months[money.months.length - 1];
  const previous = money?.months[money.months.length - 2];
  const change = latest && previous && previous.gross_minor ? Math.round(((latest.gross_minor - previous.gross_minor) / previous.gross_minor) * 100) : null;
  const { channels, cases } = data;

  const figures: { label: string; value: string; hint: string }[] = [];
  if (data.money) {
    figures.push(
      { label: latest ? `Gross revenue · ${monthName(latest.period, true)}` : 'Gross revenue', value: latest ? amount(latest.gross_minor, money!.currency) : '—', hint: change === null ? (latest ? 'First month on record' : 'No report imported yet') : `${change >= 0 ? '▲' : '▼'} ${Math.abs(change)}% on ${monthName(previous!.period)}` },
      { label: 'Our share', value: latest ? amount(latest.ours_minor, money!.currency) : '—', hint: latest && latest.gross_minor ? `${Math.round((latest.ours_minor / latest.gross_minor) * 100)}% of gross` : ' ' },
      { label: 'Owed to creators', value: money ? amount(money.owed_minor, money.currency) : '—', hint: 'Not yet in a paid batch' },
    );
  }
  if (channels) figures.push({ label: 'Channels linked', value: channels.linked.toLocaleString(), hint: `${(channels.ready + channels.invited).toLocaleString()} waiting to join` });
  if (cases) figures.push({ label: 'Open claims and strikes', value: cases.open.toLocaleString(), hint: cases.strikes ? `${cases.strikes} ${cases.strikes === 1 ? 'strike' : 'strikes'}` : 'No strikes' });

  const actions: [number, string, string, View, string?][] = [
    [cases?.strikes ?? 0, 'Strikes', 'Reply before the platform deadline', 'rights', 'bad'],
    [cases?.overdue ?? 0, 'Cases past their deadline', 'Open and overdue', 'rights', 'bad'],
    [cases?.claims ?? 0, 'Claims', 'Release or dispute', 'rights', 'warn'],
    [data.new_applications ?? 0, 'New creator applications', 'Approve or reject', 'inbox'],
    [channels?.unverified ?? 0, 'Channels to check ownership', 'Look for the code on the channel', 'network'],
    [channels?.ready ?? 0, 'Channels ready to invite', 'Ownership verified', 'network'],
    [channels?.terms_pending ?? 0, 'Linked channels without new YouTube terms', 'Due 31 January 2027', 'network', 'warn'],
    [data.batches_to_approve ?? 0, 'Payout batches to approve', 'A second person must approve', 'finance'],
  ];
  const due = actions.filter(([n]) => n > 0);

  const steps: [string, number | undefined, View][] = [
    ['New applications', data.new_applications, 'inbox'],
    ['Creators in screening', data.creators_in_screening, 'creators'],
    ['Ownership to check', channels?.unverified, 'network'],
    ['Ready to invite', channels?.ready, 'network'],
    ['Invited', channels?.invited, 'network'],
    ['Linked', channels?.linked, 'network'],
  ];

  return (
    <>
      <PageHeader title="Network overview" description="Channels, revenue, rights and payouts, counted from your own records.">
        {me.permissions.includes('finance.prepare') && <button className="primary" onClick={() => open('finance')}><Icon name="plus" /> Import revenue report</button>}
      </PageHeader>
      {data.money && data.money.length > 1 && (
        <Segmented value={money!.currency} options={data.money.map((m) => m.currency)} onChange={setCurrency} all={false} />
      )}

      {figures.length > 0 && (
        <div className="figures">
          {figures.map((f) => (
            <div key={f.label}>
              <span>{f.label}</span>
              <b>{f.value}</b>
              <small>{f.hint}</small>
            </div>
          ))}
        </div>
      )}

      <div className="split2">
        <div>
          {data.money && (money?.months.length ? <Revenue money={money} /> : (
            <section className="block">
              <h3>Revenue by month</h3>
              <Empty icon="chart" title="No revenue yet">It appears after your team imports the first platform report.</Empty>
            </section>
          ))}
        </div>
        <section className="block">
          <h3>Needs action</h3>
          {due.length === 0 && <Empty icon="check" title="Nothing needs action" />}
          <ul className="actionlist">
            {due.map(([n, name, hint, view, tone]) => (
              <li key={name}>
                <b className={tone}>{n.toLocaleString()}</b>
                <span>{name}<small>{hint}</small></span>
                <button onClick={() => open(view)}>Open</button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {money && (
        <div className="split2">
          <section className="block">
            <h3>Top channels{latest ? ` · ${monthName(latest.period, true)}` : ''}</h3>
            {money.top_channels.length === 0 ? <Empty icon="network" title="No channel revenue yet" /> : (
              <div className="tablecard flat">
                <table>
                  <thead><tr><th>Channel</th><th className="num">Gross</th><th className="num">Share</th><th className="num">Our cut</th><th>Status</th></tr></thead>
                  <tbody>
                    {money.top_channels.map((ch) => (
                      <tr key={ch.id}>
                        <td><b>{ch.creator_name ?? ch.external_id}</b><br /><span className="muted">{[ch.platform && (ch.platform === 'youtube' ? 'YouTube' : title(ch.platform)), ch.external_id].filter(Boolean).join(' · ')}</span></td>
                        <td className="num">{amount(ch.gross_minor, money.currency)}</td>
                        <td className="num">{ch.share_bps / 100}%</td>
                        <td className="num"><b>{amount(ch.ours_minor, money.currency)}</b></td>
                        <td>{ch.network_status === 'linked' && ch.platform === 'youtube' && !ch.terms_accepted ? <Badge value="terms_not_accepted" /> : <Badge value={ch.network_status ?? 'removed'} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="block">
            <h3>Money check{money.bank_check ? ` · ${monthName(money.bank_check.period, true)}` : ''}</h3>
            {money.bank_check ? (
              <ul className="facts">
                <li><span>reports say</span><b>{amount(money.bank_check.reported_minor, money.currency)}</b></li>
                <li><span>received in bank</span><b>{amount(money.bank_check.received_minor, money.currency)}</b></li>
                <li><span>difference</span><b className={money.bank_check.difference_minor ? 'late' : 'on'}>{amount(money.bank_check.difference_minor, money.currency)}</b></li>
                <li><span>payouts</span><Badge value={money.bank_check.covered ? 'allowed' : 'blocked'} /></li>
              </ul>
            ) : <p className="muted">No platform report to check yet.</p>}
          </section>
        </div>
      )}

      {channels && (
        <section className="block">
          <h3>Channel onboarding</h3>
          <div className="pipeline">
            {steps.filter(([, count]) => count !== undefined).map(([name, count, view]) => (
              <button key={name} className={count ? 'stage has' : 'stage'} onClick={() => open(view)}>
                <b>{count!.toLocaleString()}</b>
                <span>{name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="locked">
        <b>Views, watch time, subscribers and RPM</b>
        Needs YouTube to grant your company API and Content Manager access. Not shown until then.
      </div>
    </>
  );
}
