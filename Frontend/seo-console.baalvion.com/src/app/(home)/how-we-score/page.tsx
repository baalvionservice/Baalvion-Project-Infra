import { SEVERITIES, Tag } from '@/components/badges';
import { Final, Heading, PageHero, Section } from '@/components/home/sections';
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
    <div>
      <PageHero trail={[['How we score', '/how-we-score']]} eyebrow="How we score" title="The score is published, so you can check our work">Every checked page starts at 100. Each problem found takes points away, never below zero. A website’s score is the average of its checked pages.</PageHero>

      <Section>
        <Heading eyebrow="Points taken" title="What each problem costs" />
        <ul className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-4">
          {SEVERITIES.map((s) => <li key={s} className="rounded-2xl border border-line bg-white p-5 text-center shadow-card"><Tag severity={s} /><p className="mt-3 text-[34px] font-semibold leading-none text-ink">−{COST[s]}</p></li>)}
        </ul>
      </Section>

      <Section tone="ground">
        <Heading eyebrow="Be careful with it" title="What the score does not tell you" />
        <ul className="mx-auto mt-10 max-w-2xl space-y-3 text-[16.5px] text-body">
          {[
            'It is our measure, not Google’s or any search engine’s.',
            'A high score does not promise a ranking or any number of visitors.',
            'It does not judge whether your writing is good or true.',
            'The checks read the page without running scripts. Where switched on, the single-page check also reports what appears once scripts run; whole-site audits do not.',
            'The free check reads one page. Findings that need the whole website appear only in audits.',
          ].map((t) => <li key={t} className="flex gap-3 rounded-xl border border-line bg-white p-4"><span aria-hidden="true" className="text-accent">•</span>{t}</li>)}
        </ul>
      </Section>

      <Section>
        <Heading eyebrow="Every check" title={`All ${checks.length} checks`}>Grouped by area. Open a group to see what each check means and how to fix it.</Heading>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {CATEGORIES.map((area) => {
            const rows = checks.filter((c) => categoryOf(c.id) === area);
            if (!rows.length) return null;
            return (
              <details key={area} className="group rounded-2xl border border-line bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 text-[17px] font-semibold text-ink">{area} ({rows.length})<span aria-hidden="true" className="text-[22px] leading-none text-accent group-open:rotate-45">+</span></summary>
                <ul className="divide-y divide-line border-t border-line">
                  {rows.map((c) => (
                    <li key={c.id} className="space-y-1 px-6 py-4">
                      <p className="flex flex-wrap items-center gap-2"><Tag severity={c.severity as Severity} /><span className="font-medium text-ink">{checkName(c.id)}</span>{c.audit === 'site' && <span className="text-[12.5px] text-muted">whole-site audits only</span>}</p>
                      <p className="text-body">{c.meaning}</p>
                      {howToFix(c.id) && <p className="text-muted">Fix: {howToFix(c.id)}</p>}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </Section>

      <Section tone="dark"><Final /></Section>
    </div>
  );
}
