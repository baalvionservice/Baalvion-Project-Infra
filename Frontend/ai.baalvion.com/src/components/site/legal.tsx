import { Container } from '@/components/ui';

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <Container width="prose" className="py-16">
      <div className="mb-8 rounded-[3px] border border-warn/30 bg-warn/10 px-4 py-3 text-sm">
        Draft for review. This document has not yet been approved by counsel and may change before launch.
      </div>
      <h1 className="heading text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated {updated}</p>
      <div className="mt-10 space-y-6 text-[0.95rem] leading-relaxed text-muted [&_h2]:heading [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">{children}</div>
    </Container>
  );
}
