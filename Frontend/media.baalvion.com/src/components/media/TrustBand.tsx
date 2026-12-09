import Link from 'next/link';
import { TRUST_POINTS } from '@/lib/media/trust';
import { wrap } from './Enterprise';

export function TrustBand() {
  return (
    <section aria-label="Why you can rely on us" className="border-b border-slate-200 bg-white text-slate-900">
      <div className={`${wrap} py-10`}>
        <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_POINTS.map(([name, text]) => (
            <div key={name} className="border-l-2 border-violet-700 pl-4">
              <dt className="font-semibold">{name}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-slate-600">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-slate-500">
          <Link href="/standards" className="font-semibold underline underline-offset-4">Read our standards</Link>, including our current status with YouTube.
        </p>
      </div>
    </section>
  );
}
