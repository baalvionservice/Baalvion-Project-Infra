export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="border-t border-foreground">
      {items.map((f) => (
        <details key={f.q} className="group border-b border-foreground [&_summary::-webkit-details-marker]:hidden">
          <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-xl font-semibold tracking-[-0.03em]">
            {f.q}
            <span className="grid h-8 w-8 shrink-0 place-items-center border border-foreground font-mono text-base transition-transform group-open:rotate-45" aria-hidden>+</span>
          </summary>
          <p className="max-w-2xl pb-6 leading-relaxed text-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}
