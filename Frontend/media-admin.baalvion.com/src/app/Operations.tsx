'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { fetchData, money, sendData, type Health, type Me, type Row, type Summary } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { CURRENCIES } from '@/lib/currencies';
import { Records, type RowAction } from './Records';
import { askText, confirmAction, toast } from './ui/feedback';
import { Breakdowns, SystemHealth } from './ui/Insights';
import { Alert, Badge, label, Loading, PageHeader } from './ui/kit';

const link = (url: string) => <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>;
const confirmThen = (question: string, body: object) => async () => ((await confirmAction(question)) ? body : null);

export function Contracts({ me, focus }: { me: Me; focus?: Focus }) {
  const manage = me.permissions.includes('contract.manage');
  const move = (label: string, status: string, from: string[]): RowAction => ({
    label, method: 'PATCH', path: (r) => `contracts/${r.id}`, body: confirmThen(`${label}?`, { status }), show: (r) => from.includes(r.status),
  });
  return (
    <Records
      title="Contracts"
      description="Agreements with creators. Wording cannot be edited after saving."
      path="contracts"
      initialSearch={focus?.q}
      columns={[
        ['Creator', (r) => r.creator_name],
        ['Title', (r) => <details><summary>{r.title}</summary><p className="message">{r.body}</p></details>],
        ['Status', (r) => <Badge value={r.status} />],
        ['Answered by', (r) => (r.accepted_name ? `${r.accepted_name}, ${new Date(r.accepted_at).toLocaleDateString()}` : '')],
      ]}
      actions={manage ? [move('Send', 'sent', ['draft']), move('Terminate', 'terminated', ['sent', 'accepted'])] : []}
      create={manage ? {
        path: 'contracts',
        button: 'Save draft',
        open: 'New contract',
        fields: [
          { name: 'creator_id', label: 'Creator', type: 'creator' },
          { name: 'title', label: 'Title' },
          { name: 'body', label: 'Agreement text (use wording your lawyer approved; it cannot be edited later)', type: 'textarea' },
        ],
      } : undefined}
    />
  );
}

export function Rights({ me, focus }: { me: Me; focus?: Focus }) {
  const manage = me.permissions.includes('rights.manage');
  const asset = (label: string, status: string): RowAction => ({
    label, method: 'PATCH', path: (r) => `assets/${r.id}`, body: confirmThen(`${label} this record?`, { status }), show: (r) => r.status === 'declared',
  });
  const step = (label: string, status: string): RowAction => ({
    label, method: 'PATCH', path: (r) => `cases/${r.id}`,
    body: async () => {
      const note = await askText(`${label}?`, 'Internal note (optional)');
      return note === null ? null : { status, ...(note ? { staff_note: note } : {}) };
    },
    show: (r) => r.status !== status && r.status !== 'closed',
  });
  return (
    <>
      <PageHeader title="Rights and claims" description="Cases raised by creators, and the works they have declared." />
      <Records
        section
        title="Copyright cases"
        path="cases"
        initialSearch={focus?.q}
        columns={[
          ['Creator', (r) => r.creator_name],
          ['Type', (r) => label(r.kind)],
          ['Details', (r) => <>{link(r.content_url)}<p className="message">{r.description}</p>{r.staff_note && <em>{r.staff_note}</em>}</>],
          ['Deadline', (r) => r.deadline],
          ['Status', (r) => <Badge value={r.status} />],
        ]}
        actions={manage ? [step('Need evidence', 'evidence_needed'), step('Review', 'under_review'), step('Submitted to platform', 'submitted'), step('Resolved', 'resolved'), step('Close', 'closed')] : []}
      />
      <Records
        section
        title="Rights records"
        path="assets"
        columns={[
          ['Creator', (r) => r.creator_name],
          ['Work', (r) => `${r.title} (${r.kind})`],
          ['Evidence', (r) => <>{link(r.reference_url)}<p className="message">{r.ownership_note}</p></>],
          ['Status', (r) => <Badge value={r.status} />],
        ]}
        actions={manage ? [asset('Verify', 'verified'), asset('Reject', 'rejected')] : []}
      />
    </>
  );
}

type ChannelStats = Record<string, { subscribers: number | null; views: number; videos: number }>;

export function Network({ me, focus }: { me: Me; focus?: Focus }) {
  const manage = me.permissions.includes('network.manage');
  const [stats, setStats] = useState<ChannelStats | null>(null);

  useEffect(() => {
    // Shown only once a YouTube API key has been set on the server.
    fetchData<{ enabled: boolean; stats: ChannelStats }>('channel-stats').then((r) => setStats(r.enabled ? r.stats : null), () => setStats(null));
  }, []);
  const patch = (label: string, body: (r: Row) => object | null, show: (r: Row) => boolean): RowAction => ({
    label, method: 'PATCH', path: (r) => `channels/${r.id}`, body, show,
  });
  return (
    <Records
      title="Channels"
      description="Channels in the CMS / MCN: ownership, link status and revenue share."
      path="channels"
      initialSearch={focus?.q}
      columns={[
        ['Creator', (r) => r.creator_name],
        ['Channel', (r) => <>{r.platform}: {r.external_id}<br />{link(r.url)}</>],
        ['Ownership', (r) => (r.verified_at ? <Badge value="verified" /> : `look for ${r.verification_code} on the channel`)],
        ...(stats ? [['Public figures (YouTube)', (r: Row) => {
          const s = stats[r.external_id];
          return s ? `${s.subscribers === null ? 'Subscribers hidden' : `${s.subscribers.toLocaleString()} subscribers`} · ${s.views.toLocaleString()} views · ${s.videos.toLocaleString()} videos` : '—';
        }] as [string, (row: Row) => string]] : []),
        ['Network', (r) => <Badge value={r.network_status} />],
        ['Our share', (r) => `${r.revenue_share_bps / 100}%`],
        ['YouTube terms, due 31 Jan 2027', (r) => (r.platform !== 'youtube' ? '' : r.terms_accepted_at ? 'accepted' : 'not confirmed')],
      ]}
      actions={manage ? [
        patch('Mark verified', confirmThen('Did you see the code on the channel itself?', { verified: true }), (r) => !r.verified_at),
        patch('Set share', async () => {
          const value = await askText('Set our share of revenue', 'Percent, as agreed in the contract', { required: true });
          return !value || Number.isNaN(Number(value)) ? null : { revenue_share_bps: Math.round(Number(value) * 100) };
        }, () => true),
        patch('Invited', () => ({ network_status: 'invited' }), (r) => Boolean(r.verified_at) && r.network_status === 'none'),
        patch('Linked', confirmThen('Has the platform confirmed the link?', { network_status: 'linked' }), (r) => r.network_status === 'invited'),
        patch('New terms accepted', confirmThen('Has the channel accepted the updated YouTube terms in YouTube Studio?', { terms_accepted: true }), (r) => r.network_status === 'linked' && !r.terms_accepted_at),
        patch('Release', confirmThen('Release this channel?', { network_status: 'released' }), (r) => r.network_status === 'linked'),
      ] : []}
    />
  );
}

function RevenueImport() {
  const [result, setResult] = useState('');
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const dry = button.value !== 'import';
    try {
      const r = await sendData<{ ready: number; imported: number; net_minor: number; problems: string[] }>('POST', 'earnings/import', { ...values, dry_run: dry });
      setResult([
        dry ? `Check: ${r.ready} lines ready, creators receive ${money(r.net_minor, values.currency)}.` : `Imported ${r.imported} lines.`,
        ...r.problems,
        r.problems.length ? 'Nothing is imported until every line is correct.' : '',
      ].join('\n'));
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'Import failed');
    }
  }
  return (
    <form onSubmit={onSubmit} className="card form">
      <h2 className="wide">Import a platform revenue report</h2>
      <label>Month<input name="period" type="month" required /></label>
      <label>Currency<select name="currency">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="wide">One line per channel: channel id,amount<textarea name="csv" required rows={5} placeholder="UCxxxxxxxx,1250.40" /></label>
      <div className="wide actions">
        <button value="check">Check first</button>
        <button className="primary" value="import">Import</button>
      </div>
      <p className="wide message" role="status">{result}</p>
    </form>
  );
}

export function Finance({ me }: { me: Me }) {
  const can = (p: string) => me.permissions.includes(`finance.${p}`);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const [batchCurrency, setBatchCurrency] = useState('USD');

  async function prepare(currency: string) {
    try {
      const batch = await sendData<{ unchecked_creators?: { name: string }[] }>('POST', 'payouts', { currency });
      const unchecked = batch.unchecked_creators ?? [];
      setError(unchecked.length ? `Batch prepared, but ${unchecked.length} creator(s) have no checked payout details: ${unchecked.map((c) => c.name).join(', ')}. Check them under Payout details before paying.` : '');
      toast(`${currency} payout batch prepared`);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare');
    }
  }

  return (
    <div key={version}>
      <PageHeader title="Revenue and payouts" description="This records amounts and approvals. No money is moved: pay through your bank, then record the reference." />
      {can('prepare') && (
        <>
          <div className="card section">
            <h2>Prepare a payout batch</h2>
            <div className="actions">
              <select aria-label="Currency" style={{ width: "auto" }} value={batchCurrency} onChange={(e) => setBatchCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
              <button onClick={() => prepare(batchCurrency)}>Prepare {batchCurrency} batch</button>
            </div>
          </div>
          {error && <Alert>{error}</Alert>}
          <RevenueImport />
        </>
      )}
      <Records
        section
        title="Money received from platforms"
        path="receipts"
        columns={[
          ['Month', (r) => r.period],
          ['Reports say', (r) => money(r.reported_minor, r.currency)],
          ['Received', (r) => money(r.received_minor, r.currency)],
          ['Difference', (r) => money(r.difference_minor, r.currency)],
          ['Payouts', (r) => <Badge value={r.covered ? 'allowed' : 'blocked'} />],
        ]}
        create={can('approve') ? {
          path: 'receipts',
          button: 'Record money received',
          open: 'Record money received',
          transform: (v) => ({ ...v, bank_currency: v.bank_amount === '0' ? '' : v.bank_currency, bank_amount: v.bank_amount === '0' ? '' : v.bank_amount }),
          fields: [
            { name: 'period', label: 'Month (YYYY-MM)' },
            { name: 'currency', label: 'Report currency', type: 'select', options: CURRENCIES },
            { name: 'amount', label: 'Amount received, in report currency' },
            { name: 'bank_reference', label: 'Bank reference' },
            { name: 'bank_currency', label: 'Bank currency', type: 'select', options: CURRENCIES },
            { name: 'bank_amount', label: 'Amount credited by bank (0 if the same)' },
          ],
        } : undefined}
      />
      <Records
        section
        title="Payout batches"
        path="payouts"
        columns={[
          ['Batch', (r) => r.id],
          ['Total', (r) => money(r.total_minor, r.currency)],
          ['Status', (r) => <Badge value={r.status} />],
          ['Prepared by', (r) => r.prepared_by],
          ['Decided by', (r) => r.approved_by],
          ['Bank reference', (r) => r.payment_reference],
          ['Payout details', (r) => (r.unchecked_creators?.length
            ? <span className="error" title={r.unchecked_creators.map((c: { name: string }) => c.name).join(', ')}>{r.unchecked_creators.length} not checked</span>
            : r.status === 'paid' || r.status === 'rejected' ? '' : <Badge value="ok" />)],
        ]}
        actions={can('approve') ? [
          { label: 'Approve', method: 'PATCH', path: (r) => `payouts/${r.id}`, body: confirmThen('Approve this batch?', { status: 'approved' }), show: (r) => r.status === 'prepared' && r.prepared_by !== me.user_id },
          { label: 'Reject', method: 'PATCH', path: (r) => `payouts/${r.id}`, body: confirmThen('Reject this batch?', { status: 'rejected' }), show: (r) => r.status === 'prepared' && r.prepared_by !== me.user_id },
          { label: 'Record payment', method: 'POST', path: (r) => `payouts/${r.id}/paid`, body: async () => { const ref = await askText('Record payment', 'Bank or provider reference', { required: true }); return ref ? { payment_reference: ref } : null; }, show: (r) => r.status === 'approved' },
        ] : []}
      />
      <Records
        section
        title="Earnings ledger"
        path="earnings"
        columns={[
          ['Creator', (r) => r.creator_name],
          ['Source', (r) => r.source],
          ['Reference', (r) => r.reference],
          ['Gross', (r) => money(r.gross_minor, r.currency)],
          ['Commission', (r) => money(r.commission_minor, r.currency)],
          ['Creator gets', (r) => money(r.net_minor, r.currency)],
          ['Batch', (r) => r.batch_id],
        ]}
        actions={can('approve') ? [{
          label: 'Brand money received', method: 'POST', path: (r) => `earnings/${r.id}/funds`,
          body: async () => { const ref = await askText('Brand money received', 'Bank reference of the brand payment', { required: true }); return ref ? { bank_reference: ref } : null; },
          show: (r) => r.source === 'campaign' && !r.funds_confirmed_by && r.created_by !== me.user_id,
        }] : []}
        create={can('prepare') ? {
          path: 'earnings',
          button: 'Record entry',
          open: 'New entry',
          fields: [
            { name: 'creator_id', label: 'Creator', type: 'creator' },
            { name: 'source', label: 'Source', type: 'select', options: ['campaign', 'platform', 'adjustment'] },
            { name: 'reference', label: 'Unique reference' },
            { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES },
            { name: 'gross', label: 'Gross amount (negative only for adjustments)' },
            { name: 'commission_percent', label: 'Commission %', type: 'number' },
          ],
        } : undefined}
      />
    </div>
  );
}

export function Privacy() {
  const close = (label: string, status: string): RowAction => ({
    label, method: 'PATCH', path: (r) => `privacy/${r.id}`, show: (r) => r.status === 'open',
    body: async () => { const outcome = await askText(`${label}?`, 'What was deleted, and what had to be kept? (the person sees this)', { required: true }); return outcome ? { status, outcome } : null; },
  });
  return (
    <>
      <Records
        title="Data deletion requests"
        description="Deleting is done by hand, within 7 days. Revoke any access, remove what the law does not require you to keep, then record the outcome."
        path="privacy"
        columns={[
          ['Account', (r) => r.user_id],
          ['Email', (r) => r.email],
          ['Due', (r) => <b className={r.overdue ? 'error' : undefined}>{new Date(r.due_at).toLocaleDateString()}</b>],
          ['Status', (r) => <Badge value={r.overdue ? 'overdue' : r.status} />],
          ['Outcome', (r) => r.outcome],
        ]}
        actions={[close('Completed', 'done'), close('Refuse', 'refused')]}
      />
    </>
  );
}

export function ReferralList() {
  return <Records title="Referrals" description="Creators who joined through another creator." path="referrals" columns={[['Invited by', (r) => r.referrer], ['New creator', (r) => r.referred]]} />;
}

export function Retention() {
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');

  async function apply() {
    const typed = await askText('Delete old records permanently?', 'This deletes the records counted in the table. Type DELETE to continue.', { required: true, confirm: 'Delete' });
    if (typed !== 'DELETE') return;
    try {
      await sendData('POST', 'retention', { confirm: 'DELETE' });
      setError('');
      setVersion((v) => v + 1);
      toast('Old records deleted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete');
    }
  }

  return (
    <>
      <Records
        key={version}
        title="Data retention"
        description="Nothing is deleted until a retention period is set on the server. Ask your lawyer how long each kind must be kept."
        path="retention"
        columns={[
          ['Kind', (r) => r.label],
          ['Keep for', (r) => (r.days ? `${r.days} days` : 'not set')],
          ['Older than that', (r) => r.count],
        ]}
      />
      {error && <Alert>{error}</Alert>}
      <button className="danger" onClick={apply}>Delete old records now</button>
    </>
  );
}

export function Reports({ me }: { me: Me }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');
  const reports = me.permissions.includes('report.read');
  const system = me.permissions.includes('health.read');

  useEffect(() => {
    if (reports) fetchData<Summary>('reports').then(setSummary, () => setError('Could not load reports.'));
    if (system) fetchData<Health>('health').then(setHealth, () => setError('Could not load system health.'));
  }, [reports, system]);

  return (
    <>
      <PageHeader title="Reports and system" description="Counts of real records, and what is switched on." />
      {error && <Alert>{error}</Alert>}
      {!error && ((reports && !summary) || (system && !health)) && <Loading />}
      <div className="dashboard">
        {summary && <Breakdowns summary={summary} />}
        {health && <SystemHealth health={health} />}
      </div>
    </>
  );
}
