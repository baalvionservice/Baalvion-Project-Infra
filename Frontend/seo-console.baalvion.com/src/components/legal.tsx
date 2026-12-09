import { formatAddress, LEGAL_ENTITY_NAME, OPERATING_ADDRESS } from '@baalvion/company';
import { PageHero, Section } from './home/sections';
import { Notice } from './ui';
import { PRODUCT } from '@/lib/text';

export function Legal({ title, path, sections }: { title: string; path: string; sections: [string, string[]][] }) {
  return (
    <div>
      <PageHero trail={[[title, path]]} eyebrow="Legal" title={title} />
      <Section>
        <article className="mx-auto max-w-2xl space-y-8 text-[16.5px]">
          {process.env.NEXT_PUBLIC_LEGAL_APPROVED !== 'true' && <Notice tone="warn">Draft for review. It is not yet in force.</Notice>}
          <p className="text-body">This applies to {PRODUCT}, run by {LEGAL_ENTITY_NAME}, {formatAddress(OPERATING_ADDRESS)}.</p>
          {sections.map(([heading, paragraphs]) => (
            <section key={heading}>
              <h2 className="text-[21px] font-semibold text-ink">{heading}</h2>
              {paragraphs.map((p) => <p key={p} className="mt-3 text-body">{p}</p>)}
            </section>
          ))}
        </article>
      </Section>
    </div>
  );
}
