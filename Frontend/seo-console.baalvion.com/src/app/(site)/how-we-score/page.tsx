import { SEVERITIES, Tag } from '@/components/badges';
import { categoryOf, CATEGORIES, howToFix } from '@/lib/checks';
import checks from '@/lib/method.json';
import { meta } from '@/lib/site';
import { checkName, PRODUCT } from '@/lib/text';
import type { Severity } from '@/lib/types';

export const metadata = meta('/how-we-score', 'How we score', `Every check ${PRODUCT} runs, what it costs a page’s score, and what the score does not tell you.`);

// The same numbers the service uses (service/score.js).
const COST: Record<Severity, number> = { critical: 50, high: 25, medium: 5, low: 2 };

export default function MethodPage() {
  return (
    <div className="space-y-10">
      <header className="max-w-2xl">
        <h1 className="text-[32px]">How we score</h1>
        <p className="mt-3">Every checked page starts at 100. Each problem found on it takes points away, never below zero. A website’s score is the average of its checked pages.</p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-4">
        {SEVERITIES.map((s) => <li key={s} className="panel p-4"><Tag severity={s} /><p className="mt-2 text-[22px] font-semibold text-ink">−{COST[s]}</p></li>)}
      </ul>
      <section className="max-w-2xl">
        <h2 className="text-[20px]">What the score does not tell you</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>It is our measure, not Google’s or any search engine’s.</li>
          <li>A high score does not promise a ranking or any number of visitors.</li>
          <li>It does not judge whether your writing is good or true.</li>
          <li>The checks read the page without running scripts. Where switched on, the single-page check also reports what appears once scripts run; whole-site audits do not.</li>
          <li>The free check reads one page. Findings that need the whole website appear only in audits.</li>
        </ul>
      </section>
      <section className="space-y-4">
        <h2 className="text-[20px]">All {checks.length} checks</h2>
        {CATEGORIES.map((area) => {
          const rows = checks.filter((c) => categoryOf(c.id) === area);
          if (!rows.length) return null;
          return (
            <details key={area} className="panel">
              <summary className="cursor-pointer px-5 py-3.5 font-semibold text-ink">{area} ({rows.length})</summary>
              <ul className="divide-y divide-line border-t border-line">
                {rows.map((c) => (
                  <li key={c.id} className="space-y-1 px-5 py-3">
                    <p className="flex flex-wrap items-center gap-2"><Tag severity={c.severity as Severity} /><span className="font-medium text-ink">{checkName(c.id)}</span>{c.audit === 'site' && <span className="text-[12.5px] text-muted">whole-site audits only</span>}</p>
                    <p>{c.meaning}</p>
                    {howToFix(c.id) && <p className="text-muted">Fix: {howToFix(c.id)}</p>}
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </section>
    </div>
  );
}
