'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { action, apiMessage, card, field } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';
import { countryOptions, currencyLabel } from '@/components/media/locale';

type Method = 'bank_in' | 'upi' | 'bank_intl' | 'paypal';

interface Account {
  method: Method;
  method_label: string;
  holder_name: string;
  country: string;
  currency: string;
  summary: string;
  tax_id_summary: string | null;
  status: 'to_check' | 'verified' | 'rejected';
  check_note: string | null;
}

interface State {
  can_save: boolean;
  methods: { value: Method; label: string }[];
  currencies: string[];
  account: Account | null;
}

/** The boxes each way of being paid needs. Values are sent as typed; the server checks them. */
const FIELDS: Record<Method, { name: string; label: string; hint?: string; optional?: boolean }[]> = {
  bank_in: [
    { name: 'account_number', label: 'Account number', hint: '9 to 18 digits' },
    { name: 'ifsc', label: 'IFSC code', hint: 'Like HDFC0001234' },
    { name: 'bank_name', label: 'Bank name' },
  ],
  upi: [{ name: 'upi_id', label: 'UPI ID', hint: 'Like name@okhdfcbank' }],
  bank_intl: [
    { name: 'account_number', label: 'Account number or IBAN' },
    { name: 'swift', label: 'SWIFT / BIC code', hint: '8 or 11 characters' },
    { name: 'bank_name', label: 'Bank name' },
    { name: 'routing_number', label: 'Routing or sort code', optional: true },
    { name: 'bank_address', label: 'Bank address', optional: true },
  ],
  paypal: [{ name: 'paypal_email', label: 'PayPal email' }],
};

const STATUS: Record<Account['status'], { text: string; tone: string }> = {
  to_check: { text: 'Waiting for our finance team to check', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  verified: { text: 'Checked: payouts go here', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  rejected: { text: 'Needs a fix before we can pay you', tone: 'bg-red-50 text-red-900 border-red-200' },
};

/** Where the creator wants to be paid. Saved details are never shown in full again, only a masked summary. */
export function PayoutDetails() {
  const [state, setState] = useState<State | null>(null);
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState<Method>('bank_in');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const countries = useMemo(() => countryOptions(), []);

  const load = () =>
    baalvion.get('/media/creator/payout-account').then(
      (res) => {
        const data: State = res.data.data;
        setState(data);
        if (data.account) setMethod(data.account.method);
        setEditing(!data.account);
      },
      (err) => setError(apiMessage(err)),
    );

  useEffect(() => {
    load();
  }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    const details = Object.fromEntries(
      FIELDS[method].map((f) => [f.name, value(f.name)]).filter(([, v]) => v !== ''),
    );
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      await baalvion.put('/media/creator/payout-account', {
        method, details, holder_name: value('holder_name'), country: value('country'), currency: value('currency'), tax_id: value('tax_id'),
      });
      await load();
    } catch (err) {
      setError(apiMessage(err));
      setFieldErrors((err as { response?: { data?: { error?: { details?: Record<string, string[]> } } } }).response?.data?.error?.details ?? {});
    } finally {
      setSaving(false);
    }
  };

  const problem = (name: string) => fieldErrors[name]?.[0] && <span className="mt-1 block text-sm text-red-700">{fieldErrors[name][0]}</span>;
  const account = state?.account;

  return (
    <section className={card}>
      <h2 className="text-2xl">Payout details</h2>
      <p className="mt-1 text-sm text-slate-600">Where we send your money. Details are stored encrypted, and our team sees only the last digits unless they are sending you a payout.</p>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}

      {account && !editing && (
        <div className="mt-4 space-y-3 text-sm">
          <p className={`rounded-lg border px-3 py-2 ${STATUS[account.status].tone}`}>
            <b>{STATUS[account.status].text}</b>
            {account.status === 'rejected' && account.check_note && <span className="block">{account.check_note}</span>}
          </p>
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
            <dt className="text-slate-500">Method</dt><dd>{account.method_label}</dd>
            <dt className="text-slate-500">Account</dt><dd>{account.summary}</dd>
            <dt className="text-slate-500">Name on account</dt><dd>{account.holder_name}</dd>
            <dt className="text-slate-500">Paid in</dt><dd>{currencyLabel(account.currency)}</dd>
            {account.tax_id_summary && (<><dt className="text-slate-500">Tax ID</dt><dd>{account.tax_id_summary}</dd></>)}
          </dl>
          <button type="button" className="font-semibold text-primary underline" onClick={() => setEditing(true)}>Change payout details</button>
        </div>
      )}

      {state && editing && !state.can_save && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">Payout details cannot be saved yet. Please check back soon.</p>
      )}

      {state && editing && state.can_save && (
        <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
          {account && <p className="text-sm text-amber-800 sm:col-span-2">Changing your details sends them back to our finance team to check, and we email you to confirm the change.</p>}
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold">How do you want to be paid?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {state.methods.map((m) => (
                <label key={m.value} className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${method === m.value ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-300'}`}>
                  <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
                  {m.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            Name on the account
            <input name="holder_name" required minLength={2} maxLength={120} defaultValue={account?.holder_name ?? ''} className={field} autoComplete="name" />
            {problem('holder_name')}
          </label>
          {FIELDS[method].map((f) => (
            <label key={`${method}-${f.name}`} className="block">
              {f.label}{f.optional && <span className="text-slate-500"> (if your bank has one)</span>}
              <input name={f.name} required={!f.optional} placeholder={f.hint} className={field} autoComplete="off" spellCheck={false} />
              {problem(f.name)}
            </label>
          ))}
          <label className="block">
            Country of the account
            <select name="country" required defaultValue={account?.country ?? (method === 'bank_in' || method === 'upi' ? 'IN' : '')} className={field}>
              <option value="">Choose</option>
              {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
            {problem('country')}
          </label>
          <label className="block">
            Currency of the account
            <select name="currency" required defaultValue={account?.currency ?? (method === 'bank_in' || method === 'upi' ? 'INR' : 'USD')} className={field}>
              {state.currencies.map((code) => <option key={code} value={code}>{currencyLabel(code)}</option>)}
            </select>
          </label>
          <label className="block">
            Tax ID <span className="text-slate-500">(PAN in India; optional)</span>
            <input name="tax_id" maxLength={30} placeholder="Like ABCDE1234F" className={field} autoComplete="off" spellCheck={false} />
            {problem('tax_id')}
          </label>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
            <button className={action} disabled={saving}>{saving ? 'Saving…' : 'Save payout details'}</button>
            {account && <button type="button" className="font-semibold underline" onClick={() => { setEditing(false); setFieldErrors({}); setError(''); }}>Cancel</button>}
          </div>
        </form>
      )}
    </section>
  );
}
