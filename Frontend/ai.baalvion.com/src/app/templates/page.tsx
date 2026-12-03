import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { TEMPLATES } from '@/content/templates';
import { Badge, Container, PageHeader } from '@/components/ui';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Templates', 'Ready-made prompts for product shots, thumbnails, ads, voiceovers and video. Open one in the studio and make it yours.', '/templates');

export default function TemplatesPage() {
  return (
    <Container className="py-16">
      <PageHeader eyebrow="Templates" title="Start from a template" description="Each template opens the studio with a tested prompt and settings. Replace the parts in [brackets] with your own details." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((t) => {
          const q = new URLSearchParams({ model: t.model, prompt: t.prompt, ...(t.params ?? {}) });
          return (
            <Link key={t.id} href={`/create/${t.category}?${q.toString()}`} className="card group flex flex-col p-5 transition-colors hover:border-line-strong">
              <div className="flex items-center justify-between">
                <Badge tone="accent">{t.use}</Badge>
                <ArrowUpRight className="h-4 w-4 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
              </div>
              <h2 className="heading mt-4 text-lg">{t.title}</h2>
              <p className="mt-2 line-clamp-3 flex-1 font-mono text-xs leading-relaxed text-muted">{t.prompt}</p>
              <p className="mt-4 text-xs capitalize text-muted">{t.category}</p>
            </Link>
          );
        })}
      </div>
    </Container>
  );
}
