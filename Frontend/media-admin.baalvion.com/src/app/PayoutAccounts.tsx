'use client';

import { useState } from 'react';
import { sendData, type Me, type Row } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { Records, type RowAction } from './Records';
import { askText, confirmAction } from './ui/feedback';
import { Badge } from './ui/kit';

const FIELD_NAMES: Record<string, string> = {
  account_number: 'Account number', ifsc: 'IFSC', bank_name: 'Bank', upi_id: 'UPI ID', swift: 'SWIFT / BIC',
  routing_number: 'Routing code', bank_address: 'Bank address', paypal_email: 'PayPal email',
};

/** Shows the full details for this row only after a reason is given. Every look is written to the audit log. */
function Reveal({ row }: { row: Row }) {
  const [shown, setShown] = useState<{ details: Record<string, string>; tax_id: string | null } | null>(null);
  const [error, setError] = useState('');

  async function show() {
    const reason = await askText('Show full payout details', 'Why do you need them? (saved in the audit log)', { required: true, confirm: 'Show' });
    if (!reason) return;
    try {
      setShown(await sendData('POST', `payout-accounts/${row.id}/reveal`, { reason }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not show the details');
    }
  }

  if (!shown) {
    return (
      <>
        <button className="link" onClick={show}>Show full details</button>
        {error && <span className="error"> {error}</span>}
      </>
    );
  }
  return (
    <div className="reveal">
      <dl>
        {Object.entries(shown.details).map(([k, v]) => (<div key={k}><dt>{FIELD_NAMES[k] ?? k}</dt><dd><code>{v}</code></dd></div>))}
        {shown.tax_id && <div><dt>Tax ID</dt><dd><code>{shown.tax_id}</code></dd></div>}
      </dl>
      <button className="link" onClick={() => setShown(null)}>Hide</button>
    </div>
  );
}

export function PayoutAccounts({ me, focus }: { me: Me; focus?: Focus }) {
  const approver = me.permissions.includes('finance.approve');
  const decide = (label: string, status: 'verified' | 'rejected'): RowAction => ({
    label,
    method: 'PATCH',
    path: (r) => `payout-accounts/${r.id}`,
    show: (r) => r.status !== status,
    body: async (r) => {
      if (status === 'verified') {
        if (!(await confirmAction(`Mark ${r.creator_name}'s details as checked? Payouts will go to ${r.summary}.`, 'Mark checked'))) return null;
        return { status, updated_at: r.updated_at };
      }
      const note = await askText('What is wrong?', 'The creator sees this and is asked to fix it', { required: true, confirm: 'Send back' });
      return note ? { status, note, updated_at: r.updated_at } : null;
    },
  });

  return (
    <Records
      title="Payout details"
      description="Where each creator wants to be paid. Numbers are stored encrypted and shown masked. Check each one before paying; any change by the creator puts it back to “To check”."
      path="payout-accounts"
      initialSearch={focus?.q}
      columns={[
        ['Creator', (r) => r.creator_name],
        ['Method', (r) => r.method_label],
        ['Account', (r) => (
          <>
            <div>{r.summary}</div>
            <small className="muted">{r.holder_name} · {r.country} · {r.currency}{r.tax_id_summary ? ` · Tax ID ${r.tax_id_summary}` : ''}</small>
            {approver && <div><Reveal row={r} /></div>}
          </>
        )],
        ['Status', (r) => <><Badge value={r.status} />{r.status === 'rejected' && r.check_note && <small className="muted"> {r.check_note}</small>}</>],
        ['Changed', (r) => new Date(r.updated_at).toLocaleDateString()],
      ]}
      actions={approver ? [decide('Mark checked', 'verified'), decide('Send back', 'rejected')] : []}
    />
  );
}
