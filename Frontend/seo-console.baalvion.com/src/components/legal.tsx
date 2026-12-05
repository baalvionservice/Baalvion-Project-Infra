import { formatAddress, LEGAL_ENTITY_NAME, OPERATING_ADDRESS } from '@baalvion/company';
import { Notice } from './ui';
import { PRODUCT } from '@/lib/text';

export function Legal({ title, sections }: { title: string; sections: [string, string[]][] }) {
  return (
    <article className="max-w-2xl space-y-6">
      <h1 className="text-[32px]">{title}</h1>
      {process.env.NEXT_PUBLIC_LEGAL_APPROVED !== 'true' && <Notice tone="warn">Draft for review. It is not yet in force.</Notice>}
      <p>This applies to {PRODUCT}, run by {LEGAL_ENTITY_NAME}, {formatAddress(OPERATING_ADDRESS)}.</p>
      {sections.map(([heading, paragraphs]) => (
        <section key={heading}>
          <h2 className="text-[18px]">{heading}</h2>
          {paragraphs.map((p) => <p key={p} className="mt-2">{p}</p>)}
        </section>
      ))}
    </article>
  );
}
