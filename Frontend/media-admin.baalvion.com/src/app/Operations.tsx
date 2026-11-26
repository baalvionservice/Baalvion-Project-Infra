'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { fetchData, money, sendData, type Me, type Row } from '@/lib/api';
import { Records, type RowAction } from './Records';

const link = (url: string) => <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>;
const confirmThen = (question: string, body: object) => () => (window.confirm(question) ? body : null);

export function Contracts({ me }: { me: Me }) {
  const manage = me.permissions.includes('contract.manage');
  const move = (label: string, status: string, from: string[]): RowAction => ({
    label, method: 'PATCH', path: (r) => `contracts/${r.id}`, body: confirmThen(`${label}?`, { status }), show: (r) => from.includes(r.status),
  });
  return (
    <Records
      title="Contracts"
      path="contracts"
      columns={[
        ['Creator', (r) => r.creator_name],
        ['Title', (r) => <details><summary>{r.title}</summary><p className="message">{r.body}</p></details>],
        ['Status', (r) => r.status],
        ['Answered by', (r) => (r.accepted_name ? `${r.accepted_name}, ${new Date(r.accepted_at).toLocaleDateString()}` : '')],
      ]}
      actions={manage ? [move('Send', 'sent', ['draft']), move('Terminate', 'terminated', ['sent', 'accepted'])] : []}
      create={manage ? {
        path: 'contracts',
        button: 'Save draft',
        fields: [
          { name: 'creator_id', label: 'Creator', type: 'creator' },
          { name: 'title', label: 'Title' },
          { name: 'body', label: 'Agreement text (use wording your lawyer approved; it cannot be edited later)', type: 'textarea' },
        ],
      } : undefined}
    />
  );
}

export function Rights({ me }: { me: Me }) {
  const manage = me.permissions.includes('rights.manage');
  const asset = (label: string, status: string): RowAction => ({
    label, method: 'PATCH', path: (r) => `assets/${r.id}`, body: confirmThen(`${label} this record?`, { status }), show: (r) => r.status === 'declared',
  });
  const step = (label: string, status: string): RowAction => ({
    label, method: 'PATCH', path: (r) => `cases/${r.id}`,
    body: () => {
      const note = window.prompt('Internal note');
      return note === null ? null : { status, ...(note ? { staff_note: note } : {}) };
    },
    show: (r) => r.status !== status && r.status !== 'closed',
  });
  return (
    <>
      <Records
        title="Copyright cases"
        path="cases"
        columns={[
          ['Creator', (r) => r.creator_name],
          ['Type', (r) => r.kind.replaceAll('_', ' ')],
          ['Details', (r) => <>{link(r.content_url)}<p className="message">{r.description}</p>{r.staff_note && <em>{r.staff_note}</em>}</>],
          ['Deadline', (r) => r.deadline],
          ['Status', (r) => r.status.replaceAll('_', ' ')],
        ]}
        actions={manage ? [step('Need evidence', 'evidence_needed'), step('Review', 'under_review'), step('Submitted to platform', 'submitted'), step('Resolved', 'resolved'), step('Close', 'closed')] : []}
      />
      <Records
        title="Rights records"
        path="assets"
        columns={[
          ['Creator', (r) => r.creator_name],
          ['Work', (r) => `${r.title} (${r.kind})`],
          ['Evidence', (r) => <>{link(r.reference_url)}<p className="message">{r.ownership_note}</p></>],
          ['Status', (r) => r.status],
        ]}
        actions={manage ? [asset('Verify', 'verified'), asset('Reject', 'rejected')] : []}
      />
    </>
  );
}

export function Network({ me }: { me: Me }) {
  const manage = me.permissions.includes('network.manage');
  const patch = (label: string, body: (r: Row) => object | null, show: (r: Row) => boolean): RowAction => ({
    label, method: 'PATCH', path: (r) => `channels/${r.id}`, body, show,
  });
  return (
    <Records
      title="Channel network (CMS / MCN)"
      path="channels"
      columns={[
        ['Creator', (r) => r.creator_name],
        ['Channel', (r) => <>{r.platform}: {r.external_id}<br />{link(r.url)}</>],
        ['Ownership', (r) => (r.verified_at ? 'verified' : `look for ${r.verification_code} on the channel`)],
        ['Network', (r) => r.network_status],
        ['Our share', (r) => `${r.revenue_share_bps / 100}%`],
        ['YouTube terms, due 31 Jan 2027', (r) => (r.platform !== 'youtube' ? '' : r.terms_accepted_at ? 'accepted' : 'not confirmed')],
      ]}
      actions={manage ? [
        patch('Mark verified', confirmThen('Did you see the code on the channel itself?', { verified: true }), (r) => !r.verified_at),
        patch('Set share', () => {
          const value = window.prompt('Our share of revenue, percent (as agreed in the contract)');
          return value === null || Number.isNaN(Number(value)) || value === '' ? null : { revenue_share_bps: Math.round(Number(value) * 100) };
        }, () => true),
        patch('Invited', () => ({ network_status: 'invited' }), (r) => Boolean(r.verified_at) && r.network_status === 'none'),
        patch('Linked', confirmThen('Has the platform confirmed the link?', { network_status: 'linked' }), (r) => r.network_status === 'invited'),
        patch('New terms accepted', confirmThen('Has the channel accepted the updated YouTube terms in YouTube Studio?', { terms_accepted: true }), (r) => r.network_status === 'linked' && !r.terms_accepted_at),
        patch('Release', confirmThen('Release this channel?', { network_status: 'released' }), (r) => r.network_status === 'linked'),
      ] : []}
    />
  );
}

function RevenueImport({ done }: { done: () => void }) {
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
      done();
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'Import failed');
    }
  }
  return (
    <form onSubmit={onSubmit} className="card form">
      <h2 className="wide">Import a platform revenue report</h2>
      <label>Month<input name="period" type="month" required /></label>
      <label>Currency<select name="currency">{['USD', 'INR', 'EUR', 'GBP'].map((c) => <option key={c}>{c}</option>)}</select></label>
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

  async function prepare(currency: string) {
    try {
      await sendData('POST', 'payouts', { currency });
      setError('');
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare');
    }
  }

  return (
    <div key={version}>
      <p className="muted">This records amounts and approvals. No money is moved: pay through your bank, then record the reference.</p>
      {can('prepare') && (
        <>
          <div className="actions">
            {['INR', 'USD', 'EUR', 'GBP'].map((c) => <button key={c} onClick={() => prepare(c)}>Prepare {c} payout batch</button>)}
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          <RevenueImport done={() => undefined} />
        </>
      )}
      <Records
        title="Money received from platforms"
        path="receipts"
        columns={[
          ['Month', (r) => r.period],
          ['Reports say', (r) => money(r.reported_minor, r.currency)],
          ['Received', (r) => money(r.received_minor, r.currency)],
          ['Difference', (r) => money(r.difference_minor, r.currency)],
          ['Payouts', (r) => (r.covered ? 'allowed' : 'blocked')],
        ]}
        create={can('approve') ? {
          path: 'receipts',
          button: 'Record money received',
          transform: (v) => ({ ...v, bank_currency: v.bank_amount === '0' ? '' : v.bank_currency, bank_amount: v.bank_amount === '0' ? '' : v.bank_amount }),
          fields: [
            { name: 'period', label: 'Month (YYYY-MM)' },
            { name: 'currency', label: 'Report currency', type: 'select', options: ['USD', 'INR', 'EUR', 'GBP'] },
            { name: 'amount', label: 'Amount received, in report currency' },
            { name: 'bank_reference', label: 'Bank reference' },
            { name: 'bank_currency', label: 'Bank currency', type: 'select', options: ['INR', 'USD', 'EUR', 'GBP'] },
            { name: 'bank_amount', label: 'Amount credited by bank (0 if the same)' },
          ],
        } : undefined}
      />
      <Records
        title="Payout batches"
        path="payouts"
        columns={[
          ['Batch', (r) => r.id],
          ['Total', (r) => money(r.total_minor, r.currency)],
          ['Status', (r) => r.status],
          ['Prepared by', (r) => r.prepared_by],
          ['Decided by', (r) => r.approved_by],
          ['Bank reference', (r) => r.payment_reference],
        ]}
        actions={can('approve') ? [
          { label: 'Approve', method: 'PATCH', path: (r) => `payouts/${r.id}`, body: confirmThen('Approve this batch?', { status: 'approved' }), show: (r) => r.status === 'prepared' && r.prepared_by !== me.user_id },
          { label: 'Reject', method: 'PATCH', path: (r) => `payouts/${r.id}`, body: confirmThen('Reject this batch?', { status: 'rejected' }), show: (r) => r.status === 'prepared' && r.prepared_by !== me.user_id },
          { label: 'Record payment', method: 'POST', path: (r) => `payouts/${r.id}/paid`, body: () => { const ref = window.prompt('Bank or provider reference'); return ref ? { payment_reference: ref } : null; }, show: (r) => r.status === 'approved' },
        ] : []}
      />
      <Records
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
          body: () => { const ref = window.prompt('Bank reference of the brand payment'); return ref ? { bank_reference: ref } : null; },
          show: (r) => r.source === 'campaign' && !r.funds_confirmed_by && r.created_by !== me.user_id,
        }] : []}
        create={can('prepare') ? {
          path: 'earnings',
          button: 'Record entry',
          fields: [
            { name: 'creator_id', label: 'Creator', type: 'creator' },
            { name: 'source', label: 'Source', type: 'select', options: ['campaign', 'platform', 'adjustment'] },
            { name: 'reference', label: 'Unique reference' },
            { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR', 'GBP'] },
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
    body: () => { const outcome = window.prompt('What was deleted, and what had to be kept? (the person sees this)'); return outcome ? { status, outcome } : null; },
  });
  return (
    <>
      <p className="muted">Deleting is done by hand, within 7 days. Revoke any access, remove what the law does not require you to keep, then record the outcome.</p>
      <Records
        title="Data deletion requests"
        path="privacy"
        columns={[
          ['Account', (r) => r.user_id],
          ['Email', (r) => r.email],
          ['Due', (r) => <b className={r.overdue ? 'error' : undefined}>{new Date(r.due_at).toLocaleDateString()}</b>],
          ['Status', (r) => (r.overdue ? 'overdue' : r.status)],
          ['Outcome', (r) => r.outcome],
        ]}
        actions={[close('Completed', 'done'), close('Refuse', 'refused')]}
      />
    </>
  );
}

export function ReferralList() {
  return <Records title="Referrals" path="referrals" columns={[['Invited by', (r) => r.referrer], ['New creator', (r) => r.referred]]} />;
}

export function Retention() {
  const [message, setMessage] = useState('');
  async function apply() {
    if (window.prompt('This permanently deletes the records counted above. Type DELETE to continue.') !== 'DELETE') return;
    try {
      await sendData('POST', 'retention', { confirm: 'DELETE' });
      setMessage('Done. Refresh to see the new counts.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not delete');
    }
  }
  return (
    <>
      <p className="muted">Nothing is deleted until a retention period is set on the server. Ask your lawyer how long each kind must be kept.</p>
      <Records
        title="Data retention"
        path="retention"
        columns={[
          ['Kind', (r) => r.label],
          ['Keep for', (r) => (r.days ? `${r.days} days` : 'not set')],
          ['Older than that', (r) => r.count],
        ]}
      />
      <button onClick={apply}>Delete old records now</button>
      <p role="status">{message}</p>
    </>
  );
}

export function Reports({ me }: { me: Me }) {
  const [summary, setSummary] = useState<Record<string, Record<string, number>> | null>(null);
  const [health, setHealth] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState('');
  const reports = me.permissions.includes('report.read');
  const system = me.permissions.includes('health.read');

  useEffect(() => {
    if (reports) fetchData('reports').then(setSummary, () => setError('Could not load reports.'));
    if (system) fetchData('health').then(setHealth, () => setError('Could not load system health.'));
  }, [reports, system]);

  return (
    <>
      <div className="title"><h1>Reports and system</h1></div>
      {error && <p role="alert" className="error">{error}</p>}
      {summary && (
        <ul className="planned">
          {Object.entries(summary).map(([name, counts]) => (
            <li key={name} className="card">
              <b>{name}</b>
              {Object.keys(counts).length === 0 && <p>none</p>}
              {Object.entries(counts).map(([status, total]) => <p key={status}>{status.replaceAll('_', ' ')}: {total}</p>)}
            </li>
          ))}
        </ul>
      )}
      {health && (
        <section className="card">
          <h2>System</h2>
          <p>Database: {health.database} · running {Math.round(health.uptime_seconds / 60)} min · notices not sent: {health.notices_waiting}</p>
          {Object.entries(health.integrations as Record<string, string>).map(([k, v]) => <p key={k}>{k.replaceAll('_', ' ')}: <b>{v}</b></p>)}
        </section>
      )}
    </>
  );
}
