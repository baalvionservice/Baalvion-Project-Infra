import Link from 'next/link';
import { getBilling, getModels } from '@/lib/api/public';
import { ButtonLink, Container, ErrorState, Notice, PageHeader } from '@/components/ui';
import { PricingCards } from '@/components/site/pricing-cards';
import { Faq } from '@/components/site/faq';
import { money, unitLabel } from '@/lib/format';
import { pageMeta } from '@/lib/seo';

export const revalidate = 300;
export const metadata = pageMeta('Pricing', 'Plans from free to business, credit packs that last a year, and transparent per-model prices in credits.', '/pricing');

const FAQS = [
  { q: 'Do unused subscription credits roll over?', a: 'No. Subscription credits are issued each billing period and expire when it ends. Purchased credit packs last for the period shown on the pack.' },
  { q: 'Which credits are used first?', a: 'The credits closest to expiring are always spent first, so nothing lapses while longer-lasting credits sit unused.' },
  { q: 'Can I cancel any time?', a: 'Yes. Cancelling stops the next renewal; you keep your plan and its credits until the end of the period you paid for.' },
  { q: 'Are prices inclusive of GST?', a: 'Prices are shown in Indian rupees. The tax treatment will be shown at checkout and on your receipt.' },
];

export default async function PricingPage() {
  const [billing, models] = await Promise.all([getBilling(), getModels()]);
  return (
    <Container className="py-16">
      <PageHeader eyebrow="Pricing" title="Simple plans, honest credits" description="Every generation costs a set number of credits, shown before you press generate. Pick a monthly plan, top up with a pack, or both." />
      {!billing ? <ErrorState message="Pricing could not be loaded right now. Please try again shortly." /> : (
        <>
          {!billing.paymentsEnabled && <div className="mb-6"><Notice tone="warn">Online payments are not switched on yet. The Free plan is open now; paid plans will be purchasable shortly.</Notice></div>}
          <PricingCards plans={billing.plans} />

          {billing.packs.length > 0 && (
            <section className="mt-16">
              <h2 className="heading text-2xl">Credit packs</h2>
              <p className="mt-2 text-sm text-muted">One-off top-ups for when a month runs long. Works with any plan, including Free.</p>
              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                {billing.packs.map((p) => (
                  <div key={p.code} className="card flex items-center justify-between p-5">
                    <div>
                      <p className="heading text-lg tabular-nums">{p.credits.toLocaleString('en-IN')} credits</p>
                      <p className="text-xs text-muted">{p.validDays ? `Valid ${p.validDays} days` : 'Never expire'}</p>
                    </div>
                    <div className="text-right">
                      <p className="heading text-xl tabular-nums">{money(p.priceMinor, p.currency)}</p>
                      <Link href={`/dashboard/billing?pack=${p.code}`} className="text-xs text-accent underline-offset-4 hover:underline">Buy</Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {models && models.length > 0 && (
        <section className="mt-16">
          <h2 className="heading text-2xl">What things cost</h2>
          <p className="mt-2 text-sm text-muted">Estimated credits per unit for each model and provider. The studio shows the exact total for your settings before you generate, and you are never charged more than that.</p>
          <div className="mt-6 overflow-x-auto rounded-card border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-xs text-muted">
                <tr><th className="px-4 py-3 font-medium">Model</th><th className="px-4 py-3 font-medium">Provider</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 text-right font-medium">Estimated credits</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {models.filter((m) => m.pricing?.creditsPerUnit).map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className="px-4 py-3 text-muted">{m.provider.name}</td>
                    <td className="px-4 py-3 capitalize text-muted">{m.category}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{m.pricing!.creditsPerUnit} <span className="text-muted">{unitLabel[m.pricing!.unit]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mx-auto mt-16 max-w-prose">
        <h2 className="heading mb-6 text-2xl">Billing questions</h2>
        <Faq items={FAQS} />
        <div className="mt-8 text-center"><ButtonLink href="/enterprise" variant="outline">Need volume pricing? Talk to us</ButtonLink></div>
      </section>
    </Container>
  );
}
