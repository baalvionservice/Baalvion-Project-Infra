'use client';

import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { ErrorState, Input, LoadingState, Notice, PageHeader, useToast } from '@/components/ui';

interface Plan { code: string; name: string; price_minor: number; currency: string; billing_interval: string; monthly_credits: number; razorpay_plan_id: string | null; active: boolean }
interface Pack { code: string; name: string; credits: number; price_minor: number; currency: string; valid_days: number | null; active: boolean }

export default function AdminPlans() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<{ plans: Plan[]; packs: Pack[] }>('/plans');
  const save = async (kind: 'plans' | 'packs', code: string, body: Record<string, unknown>) => {
    const r = await api.patch(`/admin/${kind}/${code}`, body);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Saved');
    void reload();
  };
  const num = (v: string) => (v === '' ? undefined : Math.trunc(Number(v)));
  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Plans and pricing" description="Prices are in paise (₹1 = 100). Changes apply to new purchases; existing subscriptions keep the Razorpay plan they were created on." />
      <div className="mb-4"><Notice>A paid plan can only be bought once it is linked to a plan created in the Razorpay dashboard with the same price and interval. Paste that plan id here.</Notice></div>
      <Table head={['Plan', 'Price (paise)', 'Credits / month', 'Razorpay plan id', 'Active']}>
        {data.plans.map((p) => (
          <tr key={p.code}>
            <Td><p className="font-medium">{p.name}</p><p className="text-xs text-muted">{p.code} · {p.billing_interval}</p></Td>
            <Td><Input type="number" defaultValue={p.price_minor} className="h-8 w-28" onBlur={(e) => num(e.target.value) !== p.price_minor && save('plans', p.code, { priceMinor: num(e.target.value) })} aria-label={`${p.name} price`} /></Td>
            <Td><Input type="number" defaultValue={p.monthly_credits} className="h-8 w-24" onBlur={(e) => num(e.target.value) !== p.monthly_credits && save('plans', p.code, { monthlyCredits: num(e.target.value) })} aria-label={`${p.name} credits`} /></Td>
            <Td>{p.billing_interval === 'none' ? <span className="text-xs text-muted">n/a</span> : <Input defaultValue={p.razorpay_plan_id ?? ''} placeholder="plan_…" className="h-8 w-44 font-mono text-xs" onBlur={(e) => (e.target.value || null) !== p.razorpay_plan_id && save('plans', p.code, { razorpayPlanId: e.target.value.trim() || null })} aria-label={`${p.name} Razorpay plan`} />}</Td>
            <Td><input type="checkbox" checked={p.active} onChange={(e) => save('plans', p.code, { active: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--accent))]" aria-label={`${p.name} active`} /></Td>
          </tr>
        ))}
      </Table>
      <h2 className="heading mb-3 mt-10 text-lg">Credit packs</h2>
      <Table head={['Pack', 'Credits', 'Price (paise)', 'Valid days', 'Active']}>
        {data.packs.map((p) => (
          <tr key={p.code}>
            <Td><p className="font-medium">{p.name}</p><p className="text-xs text-muted">{p.code}</p></Td>
            <Td><Input type="number" defaultValue={p.credits} className="h-8 w-24" onBlur={(e) => num(e.target.value) !== p.credits && save('packs', p.code, { credits: num(e.target.value) })} aria-label={`${p.name} credits`} /></Td>
            <Td><Input type="number" defaultValue={p.price_minor} className="h-8 w-28" onBlur={(e) => num(e.target.value) !== p.price_minor && save('packs', p.code, { priceMinor: num(e.target.value) })} aria-label={`${p.name} price`} /></Td>
            <Td><Input type="number" defaultValue={p.valid_days ?? ''} className="h-8 w-20" onBlur={(e) => (num(e.target.value) ?? null) !== p.valid_days && save('packs', p.code, { validDays: num(e.target.value) ?? null })} aria-label={`${p.name} validity`} /></Td>
            <Td><input type="checkbox" checked={p.active} onChange={(e) => save('packs', p.code, { active: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--accent))]" aria-label={`${p.name} active`} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
